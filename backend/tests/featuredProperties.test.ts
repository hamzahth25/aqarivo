import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Pin the test database BEFORE anything that opens a connection is loaded.
process.env.POSTGRES_DB = "aqarivo_test";

const { pool } = await import("../src/config/database");
const { env } = await import("../src/config/env");
const { default: app } = await import("../src/app");
const subscriptions = await import("../src/services/subscriptions-service");

const dbReady = await pool
    .query("SELECT 1 FROM properties LIMIT 1")
    .then(() => true)
    .catch(() => false);

/** Featured listings within the plan quota (AQR-62). */
describe.skipIf(!dbReady)("featured properties API (database)", () => {
    const tag = `ft${Date.now()}`;
    const userIds: number[] = [];
    const planIds: number[] = [];
    let server: Server;
    let base: string;
    let adminId: number;

    async function makeUser(role: "owner" | "customer" | "admin", name: string, status = "active") {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role, status) VALUES ($1, $2, 'not-a-real-hash', $3, $4) RETURNING id`,
            [`${tag} ${name}`, `${tag}-${name}@test.local`, role, status]
        );
        userIds.push(rows[0].id);
        return { id: rows[0].id, token: jwt.sign({ sub: String(rows[0].id) }, env.JWT_SECRET, { algorithm: "HS256" }) };
    }

    /** An owner on a paid plan with the given featured limit, ending in `endsInDays`. */
    async function makePaidOwner(name: string, featuredLimit: number, endsInDays = 30) {
        const owner = await makeUser("owner", name);
        const plan = await pool.query<{ id: number }>(
            `INSERT INTO subscription_plans (code, name_en, name_ar, price, duration_days, listing_limit, featured_limit)
             VALUES ($1, $2, 'خطة', 10, 30, 50, $3) RETURNING id`,
            [`${tag}-${planIds.length}`, `${tag} Plan ${planIds.length}`, featuredLimit]
        );
        planIds.push(plan.rows[0].id);
        const sub = await pool.query<{ id: number }>(
            `INSERT INTO subscriptions (owner_id, plan_id, price, currency, duration_days, listing_limit, featured_limit, status, starts_at, ends_at)
             VALUES ($1, $2, 10, 'USD', 30, 50, $3, 'active', now() - interval '1 day', now() + make_interval(days => $4::int)) RETURNING id`,
            [owner.id, plan.rows[0].id, featuredLimit, endsInDays]
        );
        return { ...owner, subscriptionId: sub.rows[0].id };
    }

    async function makeListing(ownerId: number, status = "approved", over: { availability?: string; featuredDays?: number } = {}) {
        const reviewed = status === "approved" || status === "rejected";
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO properties (owner_id, city_id, property_type_id, title, description, listing_type, rent_period, price, currency, area_sqm,
                    address, status, availability, reviewed_by, reviewed_at, featured_until)
             SELECT $1, (SELECT min(id) FROM cities), (SELECT min(id) FROM property_types), $2, 'Test',
                    CASE WHEN $4 = 'rented' THEN 'rent' ELSE 'sale' END, CASE WHEN $4 = 'rented' THEN 'monthly' END, 1000, 'USD', 50, 'Addr',
                    $3::varchar, $4::varchar, $5::int, CASE WHEN $5::int IS NULL THEN NULL ELSE now() END,
                    CASE WHEN $6::int IS NULL THEN NULL ELSE now() + make_interval(days => $6::int) END
             RETURNING id`,
            [ownerId, `${tag} listing`, status, over.availability ?? "available", reviewed ? adminId : null, over.featuredDays ?? null]
        );
        return rows[0].id;
    }

    async function call(method: string, path: string, token?: string, body?: unknown) {
        const response = await fetch(`${base}/api/v1${path}`, {
            method,
            headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        const text = await response.text();
        return { status: response.status, headers: response.headers, body: text ? (JSON.parse(text) as any) : null };
    }

    const feature = (token: string | undefined, propertyId: number, days = 7, extra: object = {}) =>
        call("POST", "/featured-properties", token, { propertyId, days, ...extra });
    const publicIds = async () => (await call("GET", "/featured-properties?limit=50")).body.data.map((p: any) => p.id as number);
    const featuredUntil = async (id: number) => (await pool.query("SELECT featured_until FROM properties WHERE id = $1", [id])).rows[0].featured_until as Date | null;

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        adminId = (await makeUser("admin", "admin")).id;
    });

    afterAll(async () => {
        const owned = "SELECT id FROM properties WHERE owner_id = ANY($1)";
        await pool.query(`DELETE FROM property_images WHERE property_id IN (${owned})`, [userIds]);
        await pool.query(`DELETE FROM property_price_history WHERE property_id IN (${owned})`, [userIds]);
        await pool.query("DELETE FROM properties WHERE owner_id = ANY($1)", [userIds]);
        await pool.query("DELETE FROM subscriptions WHERE owner_id = ANY($1)", [userIds]);
        await pool.query("DELETE FROM subscription_plans WHERE id = ANY($1)", [planIds]);
        await pool.query("DELETE FROM users WHERE id = ANY($1)", [userIds]);
        await new Promise((resolve) => server.close(resolve));
        await pool.end();
    });

    describe("featuring a listing", () => {
        it("needs a signed-in owner", async () => {
            const owner = await makePaidOwner("auth-owner", 2);
            const id = await makeListing(owner.id);
            expect((await feature(undefined, id)).status).toBe(401);
            expect((await feature((await makeUser("customer", "cust")).token, id)).status).toBe(403);
            expect((await feature((await makeUser("admin", "adm")).token, id)).status).toBe(403);
            expect((await call("GET", "/featured-properties/mine")).status).toBe(401);
            expect((await call("DELETE", `/featured-properties/${id}`)).status).toBe(401);
        });

        it("promotes an approved listing for the chosen days and shows it publicly", async () => {
            const owner = await makePaidOwner("happy", 2);
            const id = await makeListing(owner.id);
            const before = Date.now();
            const result = await feature(owner.token, id, 7);
            expect(result.status).toBe(201);
            const until = new Date(result.body.data.featured_until).getTime();
            expect(until - before).toBeGreaterThan(7 * 86_400_000 - 5000);
            expect(until - before).toBeLessThan(7 * 86_400_000 + 5000);
            expect(await publicIds()).toContain(id);
        });

        it("is refused on the free plan, which has no featured placements", async () => {
            const owner = await makeUser("owner", "free-owner");
            const id = await makeListing(owner.id);
            const result = await feature(owner.token, id);
            expect(result.status).toBe(403);
            expect(result.body.code).toBe("FEATURED_NOT_INCLUDED");
            expect(await featuredUntil(id)).toBeNull();
        });

        it.each(["draft", "pending", "rejected", "archived"])("refuses a %s listing", async (status) => {
            const owner = await makePaidOwner(`st-${status}`, 2);
            const id = await makeListing(owner.id, status);
            const result = await feature(owner.token, id);
            expect(result.status).toBe(400);
            expect(result.body.code).toBe("NOT_ELIGIBLE");
            expect(await featuredUntil(id)).toBeNull();
        });

        it.each(["sold", "rented"])("refuses a %s listing", async (availability) => {
            const owner = await makePaidOwner(`av-${availability}`, 2);
            const id = await makeListing(owner.id, "approved", { availability });
            expect((await feature(owner.token, id)).body.code).toBe("NOT_ELIGIBLE");
        });

        it("treats someone else's or a missing listing as not found", async () => {
            const owner = await makePaidOwner("mine", 2);
            const other = await makePaidOwner("theirs", 2);
            const theirs = await makeListing(other.id);
            expect((await feature(owner.token, theirs)).status).toBe(404);
            expect(await featuredUntil(theirs)).toBeNull();
            expect((await feature(owner.token, 2147483647)).status).toBe(404);
        });

        it("will not feature a listing that is already featured", async () => {
            const owner = await makePaidOwner("twice", 3);
            const id = await makeListing(owner.id);
            expect((await feature(owner.token, id)).status).toBe(201);
            const again = await feature(owner.token, id);
            expect(again.status).toBe(409);
            expect(again.body.code).toBe("ALREADY_FEATURED");
        });

        it("validates the request and ignores no extra fields", async () => {
            const owner = await makePaidOwner("valid", 2);
            const id = await makeListing(owner.id);
            for (const bad of [{ days: 0 }, { days: 31 }, { days: 2.5 }, { days: "7" }, { propertyId: "x" }, { featuredUntil: "2099-01-01" }, { until: "2099-01-01" }]) {
                const result = await call("POST", "/featured-properties", owner.token, { propertyId: id, days: 7, ...bad });
                expect(result.status).toBe(400);
            }
            expect((await call("POST", "/featured-properties", owner.token, { propertyId: id })).status).toBe(400);
            expect(await featuredUntil(id)).toBeNull();
        });
    });

    describe("quota and expiry", () => {
        it("stops at the plan's featured limit", async () => {
            const owner = await makePaidOwner("quota", 2);
            const [a, b, c] = [await makeListing(owner.id), await makeListing(owner.id), await makeListing(owner.id)];
            expect((await feature(owner.token, a)).status).toBe(201);
            expect((await feature(owner.token, b)).status).toBe(201);
            const third = await feature(owner.token, c);
            expect(third.status).toBe(403);
            expect(third.body.code).toBe("FEATURED_LIMIT_REACHED");
            expect(await featuredUntil(c)).toBeNull();
        });

        it("frees a slot when a promotion is removed", async () => {
            const owner = await makePaidOwner("free-slot", 1);
            const [a, b] = [await makeListing(owner.id), await makeListing(owner.id)];
            await feature(owner.token, a);
            expect((await feature(owner.token, b)).status).toBe(403);
            expect((await call("DELETE", `/featured-properties/${a}`, owner.token)).status).toBe(204);
            expect((await feature(owner.token, b)).status).toBe(201);
            expect(await publicIds()).not.toContain(a);
        });

        it("does not count, or show, a promotion that has ended", async () => {
            const owner = await makePaidOwner("expired", 1);
            const old = await makeListing(owner.id, "approved", { featuredDays: 5 });
            await pool.query("UPDATE properties SET featured_until = now() - interval '1 second' WHERE id = $1", [old]);
            expect(await publicIds()).not.toContain(old);
            const mine = await call("GET", "/featured-properties/mine", owner.token);
            expect(mine.body.data.quota.used).toBe(0);
            const fresh = await makeListing(owner.id);
            expect((await feature(owner.token, fresh)).status).toBe(201);
            // The old one can be promoted again, since it is no longer featured.
            await call("DELETE", `/featured-properties/${fresh}`, owner.token);
            expect((await feature(owner.token, old)).status).toBe(201);
        });

        it("will not run past the end of the subscription", async () => {
            const owner = await makePaidOwner("short-sub", 2, 3);
            const id = await makeListing(owner.id);
            const result = await feature(owner.token, id, 10);
            expect(result.status).toBe(400);
            expect(result.body.code).toBe("PROMOTION_EXCEEDS_SUBSCRIPTION");
            expect((await feature(owner.token, id, 2)).status).toBe(201);
        });

        it("lets only as many simultaneous requests through as there is room for", async () => {
            const owner = await makePaidOwner("race", 1);
            const ids = await Promise.all([1, 2, 3, 4, 5].map(() => makeListing(owner.id)));
            const results = await Promise.all(ids.map((id) => feature(owner.token, id)));
            expect(results.filter((r) => r.status === 201)).toHaveLength(1);
            expect(results.filter((r) => r.status === 403)).toHaveLength(4);
        });

        it("does not deadlock with listing submissions by the same owner", async () => {
            const owner = await makePaidOwner("lock-order", 5);
            const ids = await Promise.all([1, 2, 3].map(() => makeListing(owner.id)));
            const submit = async () => {
                const client = await pool.connect();
                try {
                    await client.query("BEGIN");
                    await subscriptions.assertListingQuota(client, owner.id);
                    await client.query(
                        `INSERT INTO properties (owner_id, city_id, property_type_id, title, description, listing_type, price, currency, area_sqm, address, status)
                         SELECT $1, (SELECT min(id) FROM cities), (SELECT min(id) FROM property_types), $2, 'Test', 'sale', 1000, 'USD', 50, 'Addr', 'pending'`,
                        [owner.id, `${tag} listing`]
                    );
                    await client.query("COMMIT");
                    return "ok";
                } catch (error) {
                    await client.query("ROLLBACK");
                    return (error as { code?: string }).code ?? "error";
                } finally {
                    client.release();
                }
            };
            const outcomes = await Promise.all([
                ...ids.map((id) => feature(owner.token, id).then((r) => String(r.status))),
                submit(), submit(), submit(),
            ]);
            expect(outcomes).not.toContain("40P01"); // deadlock detected
            expect(outcomes.slice(0, 3)).toEqual(["201", "201", "201"]);
            expect(outcomes.slice(3)).toEqual(["ok", "ok", "ok"]);
        });
    });

    describe("removing a promotion", () => {
        it("is allowed only for the owner, and is safe to repeat", async () => {
            const owner = await makePaidOwner("remove", 2);
            const other = await makePaidOwner("remove-other", 2);
            const id = await makeListing(owner.id);
            await feature(owner.token, id);
            expect((await call("DELETE", `/featured-properties/${id}`, other.token)).status).toBe(404);
            expect(await featuredUntil(id)).not.toBeNull();
            expect((await call("DELETE", `/featured-properties/${id}`, owner.token)).status).toBe(204);
            expect((await call("DELETE", `/featured-properties/${id}`, owner.token)).status).toBe(204);
            expect(await featuredUntil(id)).toBeNull();
            expect((await call("DELETE", "/featured-properties/abc", owner.token)).status).toBe(400);
        });
    });

    describe("the owner's view", () => {
        it("lists only the caller's approved listings with the quota", async () => {
            const owner = await makePaidOwner("view", 3, 20);
            const other = await makePaidOwner("view-other", 3);
            const featured = await makeListing(owner.id);
            const plain = await makeListing(owner.id);
            const pending = await makeListing(owner.id, "pending");
            const theirs = await makeListing(other.id);
            await feature(owner.token, featured, 5);

            const result = await call("GET", "/featured-properties/mine", owner.token);
            expect(result.status).toBe(200);
            const ids = result.body.data.listings.map((l: any) => l.id);
            expect(ids).toEqual([featured, plain]);
            expect(ids).not.toContain(pending);
            expect(ids).not.toContain(theirs);
            expect(result.body.data.listings[0].is_featured).toBe(true);
            expect(result.body.data.listings[1].is_featured).toBe(false);
            expect(result.body.data.quota).toMatchObject({ limit: 3, used: 1, remaining: 2, max_days: 19 });
            expect(result.body.data.quota.plan.code).toContain(tag);
        });

        it("shows no room on the free plan and caps the days at 30 on a long plan", async () => {
            const free = await makeUser("owner", "view-free");
            expect((await call("GET", "/featured-properties/mine", free.token)).body.data.quota).toMatchObject({ limit: 0, remaining: 0, max_days: 0 });
            const long = await makePaidOwner("view-long", 1, 90);
            expect((await call("GET", "/featured-properties/mine", long.token)).body.data.quota.max_days).toBe(30);
        });
    });

    describe("what the marketplace shows", () => {
        it("needs no sign-in, returns card fields, and can be cached briefly", async () => {
            const owner = await makePaidOwner("pub", 2);
            const id = await makeListing(owner.id);
            await feature(owner.token, id);
            const result = await call("GET", "/featured-properties?limit=50");
            expect(result.status).toBe(200);
            expect(result.headers.get("cache-control")).toBe("public, max-age=60");
            const card = result.body.data.find((p: any) => p.id === id);
            expect(card).toMatchObject({ title: `${tag} listing`, price: 1000, currency: "USD", listing_type: "sale", verified: false });
            for (const key of ["city_en", "city_ar", "country_en", "country_ar", "property_type", "cover_url", "featured_until", "area_sqm"]) {
                expect(card).toHaveProperty(key);
            }
            expect(card).not.toHaveProperty("owner_id");
        });

        it("includes the cover image when there is one", async () => {
            const owner = await makePaidOwner("pub-cover", 2);
            const id = await makeListing(owner.id);
            await pool.query(`INSERT INTO property_images (property_id, image_url, public_id, is_cover) VALUES ($1, 'https://img.test/c.jpg', $2, true)`, [id, `${tag}-cover`]);
            await feature(owner.token, id);
            const card = (await call("GET", "/featured-properties?limit=50")).body.data.find((p: any) => p.id === id);
            expect(card.cover_url).toBe("https://img.test/c.jpg");
        });

        it("hides a promotion when the listing, owner or plan no longer qualifies", async () => {
            const owner = await makePaidOwner("pub-hide", 5);
            const ids = await Promise.all([1, 2, 3, 4].map(() => makeListing(owner.id, "approved", { featuredDays: 5 })));
            const [archived, sold, plain, kept] = ids;
            expect(await publicIds()).toEqual(expect.arrayContaining(ids));

            await pool.query("UPDATE properties SET status = 'archived', reviewed_by = $2, reviewed_at = now() WHERE id = $1", [archived, adminId]);
            await pool.query("UPDATE properties SET availability = 'sold' WHERE id = $1", [sold]);
            await pool.query("UPDATE properties SET featured_until = NULL WHERE id = $1", [plain]);
            const shown = await publicIds();
            expect(shown).toContain(kept);
            for (const gone of [archived, sold, plain]) expect(shown).not.toContain(gone);

            await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [owner.id]);
            expect(await publicIds()).not.toContain(kept);
            await pool.query("UPDATE users SET status = 'active' WHERE id = $1", [owner.id]);
            expect(await publicIds()).toContain(kept);

            await pool.query("UPDATE subscriptions SET ends_at = now() - interval '1 second', starts_at = now() - interval '2 days' WHERE id = $1", [owner.subscriptionId]);
            expect(await publicIds()).not.toContain(kept);
        });

        it("hides listings of an owner whose plan has no featured placements", async () => {
            const owner = await makePaidOwner("pub-nofeat", 0);
            const id = await makeListing(owner.id, "approved", { featuredDays: 5 });
            expect(await publicIds()).not.toContain(id);
        });

        it("validates the limit and returns the newest promotions first", async () => {
            expect((await call("GET", "/featured-properties?limit=0")).status).toBe(400);
            expect((await call("GET", "/featured-properties?limit=51")).status).toBe(400);
            const owner = await makePaidOwner("pub-order", 5);
            const first = await makeListing(owner.id, "approved", { featuredDays: 3 });
            const second = await makeListing(owner.id, "approved", { featuredDays: 9 });
            const ids = await publicIds();
            expect(ids.indexOf(second)).toBeLessThan(ids.indexOf(first));
            expect((await call("GET", "/featured-properties?limit=1")).body.data).toHaveLength(1);
        });
    });
});
