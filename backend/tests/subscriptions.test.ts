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
    .query("SELECT 1 FROM subscriptions LIMIT 1")
    .then(() => true)
    .catch(() => false);

/** Owner limits and their enforcement (AQR-57). */
describe.skipIf(!dbReady)("subscription limits (database)", () => {
    const tag = `sl${Date.now()}`;
    const userIds: number[] = [];
    const planIds: number[] = [];
    let server: Server;
    let base: string;
    let adminId: number;

    async function makeUser(role: "owner" | "admin", name: string) {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, 'not-a-real-hash', $3) RETURNING id`,
            [`${tag} ${name}`, `${tag}-${name}@test.local`, role]
        );
        userIds.push(rows[0].id);
        return { id: rows[0].id, token: jwt.sign({ sub: String(rows[0].id) }, env.JWT_SECRET, { algorithm: "HS256" }) };
    }

    async function makeListing(ownerId: number, status: string, featuredDays?: number) {
        const approved = status === "approved";
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO properties (owner_id, city_id, property_type_id, title, description, listing_type, price, currency, area_sqm,
                    address, status, reviewed_by, reviewed_at, featured_until)
             SELECT $1, (SELECT min(id) FROM cities), (SELECT min(id) FROM property_types), $2, 'Test', 'sale', 1000, 'USD', 50, 'Addr',
                    $3::varchar, $4::int, CASE WHEN $4::int IS NULL THEN NULL ELSE now() END,
                    CASE WHEN $5::int IS NULL THEN NULL ELSE now() + make_interval(days => $5::int) END
             RETURNING id`,
            [ownerId, `${tag} listing`, status, approved || status === "rejected" ? adminId : null, featuredDays ?? null]
        );
        return rows[0].id;
    }

    /** A paid plan and an active subscription for the owner. */
    async function subscribe(ownerId: number, listingLimit: number, featuredLimit: number, endsInDays = 30) {
        const plan = await pool.query<{ id: number }>(
            `INSERT INTO subscription_plans (code, name_en, name_ar, price, duration_days, listing_limit, featured_limit)
             VALUES ($1, $2, 'خطة', 10, 30, $3, $4) RETURNING id`,
            [`${tag}-${planIds.length}`, `${tag} Plan ${planIds.length}`, listingLimit, featuredLimit]
        );
        planIds.push(plan.rows[0].id);
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO subscriptions (owner_id, plan_id, price, currency, duration_days, listing_limit, featured_limit, status, starts_at, ends_at)
             VALUES ($1, $2, 10, 'USD', 30, $3, $4, 'active', now() - interval '1 day', now() + make_interval(days => $5::int)) RETURNING id`,
            [ownerId, plan.rows[0].id, listingLimit, featuredLimit, endsInDays]
        );
        return rows[0].id;
    }

    /** What a real submit does: check the quota and add the listing in one transaction. */
    async function submit(ownerId: number) {
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            await subscriptions.assertListingQuota(client, ownerId);
            await client.query(
                `INSERT INTO properties (owner_id, city_id, property_type_id, title, description, listing_type, price, currency, area_sqm, address, status)
                 SELECT $1, (SELECT min(id) FROM cities), (SELECT min(id) FROM property_types), $2, 'Test', 'sale', 1000, 'USD', 50, 'Addr', 'pending'`,
                [ownerId, `${tag} listing`]
            );
            await client.query("COMMIT");
            return "ok";
        } catch (error) {
            await client.query("ROLLBACK");
            return (error as { code?: string }).code ?? "error";
        } finally {
            client.release();
        }
    }

    async function featuredCheck(ownerId: number, days: number) {
        const client = await pool.connect();
        try {
            await subscriptions.assertFeaturedQuota(client, ownerId, new Date(Date.now() + days * 86_400_000));
            return "ok";
        } catch (error) {
            return (error as { code?: string }).code ?? "error";
        } finally {
            client.release();
        }
    }

    async function call(path: string, token?: string) {
        const response = await fetch(`${base}/api/v1${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        return { status: response.status, body: (await response.json()) as any };
    }

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        adminId = (await makeUser("admin", "admin")).id;
    });

    afterAll(async () => {
        const owned = "SELECT id FROM properties WHERE owner_id = ANY($1)";
        await pool.query(`DELETE FROM property_price_history WHERE property_id IN (${owned})`, [userIds]);
        await pool.query("DELETE FROM properties WHERE owner_id = ANY($1)", [userIds]);
        await pool.query("DELETE FROM subscriptions WHERE owner_id = ANY($1)", [userIds]);
        await pool.query("DELETE FROM subscription_plans WHERE id = ANY($1)", [planIds]);
        await pool.query("DELETE FROM users WHERE id = ANY($1)", [userIds]);
        await new Promise((resolve) => server.close(resolve));
        await pool.end();
    });

    describe("GET /subscriptions/me", () => {
        it("needs an owner account", async () => {
            expect((await call("/subscriptions/me")).status).toBe(401);
            const admin = await makeUser("admin", "admin2");
            expect((await call("/subscriptions/me", admin.token)).status).toBe(403);
        });

        it("gives an owner with no subscription the free plan and shows usage", async () => {
            const owner = await makeUser("owner", "free-owner");
            await makeListing(owner.id, "approved");
            await makeListing(owner.id, "pending");
            await makeListing(owner.id, "draft");
            const result = await call("/subscriptions/me", owner.token);
            expect(result.status).toBe(200);
            expect(result.body.data).toMatchObject({
                plan: { code: "free" }, subscription_id: null, ends_at: null,
                limits: { listings: 3, featured: 0 }, usage: { listings: 2, featured: 0 }, remaining: { listings: 1, featured: 0 },
            });
        });

        it("shows the paid plan the owner bought", async () => {
            const owner = await makeUser("owner", "paid-owner");
            const subscriptionId = await subscribe(owner.id, 12, 4);
            const result = await call("/subscriptions/me", owner.token);
            expect(result.body.data).toMatchObject({ subscription_id: subscriptionId, limits: { listings: 12, featured: 4 } });
        });

        it("uses the limits the owner bought, not the plan's current ones", async () => {
            const owner = await makeUser("owner", "snapshot-owner");
            await subscribe(owner.id, 6, 1);
            await pool.query("UPDATE subscription_plans SET listing_limit = 100, featured_limit = 50 WHERE id = $1", [planIds[planIds.length - 1]]);
            const result = await call("/subscriptions/me", owner.token);
            expect(result.body.data.limits).toEqual({ listings: 6, featured: 1 });
        });

        it("falls back to the free plan once the subscription has ended", async () => {
            const owner = await makeUser("owner", "expired-owner");
            const subscriptionId = await subscribe(owner.id, 30, 5);
            await pool.query("UPDATE subscriptions SET starts_at = now() - interval '40 days', ends_at = now() - interval '1 second' WHERE id = $1", [subscriptionId]);
            const result = await call("/subscriptions/me", owner.token);
            expect(result.body.data.plan.code).toBe("free");
            const row = await pool.query("SELECT status FROM subscriptions WHERE id = $1", [subscriptionId]);
            expect(row.rows[0].status).toBe("expired");
        });
    });

    describe("listing limit", () => {
        it("allows listings up to the limit and blocks the next one", async () => {
            const owner = await makeUser("owner", "limit-owner");
            for (let i = 0; i < 3; i++) expect(await submit(owner.id)).toBe("ok");
            const blocked = await pool.connect();
            try {
                await expect(subscriptions.assertListingQuota(blocked, owner.id)).rejects.toMatchObject({ status: 403, code: "LISTING_LIMIT_REACHED" });
            } finally {
                blocked.release();
            }
        });

        it("does not count drafts, rejected or archived listings", async () => {
            const owner = await makeUser("owner", "uncounted-owner");
            await makeListing(owner.id, "draft");
            await makeListing(owner.id, "rejected");
            await makeListing(owner.id, "archived");
            await makeListing(owner.id, "pending");
            await makeListing(owner.id, "pending");
            expect(await submit(owner.id)).toBe("ok");
            expect(await submit(owner.id)).not.toBe("ok");
        });

        it("raises the limit while a paid subscription is active", async () => {
            const owner = await makeUser("owner", "upgrade-owner");
            for (let i = 0; i < 3; i++) await submit(owner.id);
            expect(await submit(owner.id)).not.toBe("ok");
            await subscribe(owner.id, 5, 0);
            expect(await submit(owner.id)).toBe("ok");
            expect(await submit(owner.id)).toBe("ok");
            expect(await submit(owner.id)).not.toBe("ok");
        });

        it("lets only as many simultaneous submissions through as there is room for", async () => {
            const owner = await makeUser("owner", "race-owner");
            await subscribe(owner.id, 2, 0);
            const results = await Promise.all([1, 2, 3, 4, 5].map(() => submit(owner.id)));
            expect(results.filter((r) => r === "ok")).toHaveLength(2);
            const count = await pool.query("SELECT count(*)::int AS n FROM properties WHERE owner_id = $1", [owner.id]);
            expect(count.rows[0].n).toBe(2);
        });

        it("blocks new listings after a plan limit is lowered, without touching existing ones", async () => {
            const owner = await makeUser("owner", "lowered-owner");
            await subscribe(owner.id, 4, 0);
            for (let i = 0; i < 3; i++) await submit(owner.id);
            await pool.query("UPDATE subscriptions SET listing_limit = 2, featured_limit = 0 WHERE owner_id = $1", [owner.id]);
            expect(await submit(owner.id)).not.toBe("ok");
            const count = await pool.query("SELECT count(*)::int AS n FROM properties WHERE owner_id = $1", [owner.id]);
            expect(count.rows[0].n).toBe(3);
        });
    });

    describe("featured limit", () => {
        it("is not available on the free plan", async () => {
            const owner = await makeUser("owner", "feat-free");
            expect(await featuredCheck(owner.id, 5)).toBe("FEATURED_NOT_INCLUDED");
            await expect(subscriptions.assertFeaturedQuota(pool as any, owner.id, new Date(Date.now() + 1000))).rejects.toMatchObject({ code: "FEATURED_NOT_INCLUDED" });
        });

        it("allows featuring up to the limit", async () => {
            const owner = await makeUser("owner", "feat-paid");
            await subscribe(owner.id, 10, 2);
            await expect(subscriptions.assertFeaturedQuota(pool as any, owner.id, new Date(Date.now() + 5 * 86_400_000))).resolves.toBeUndefined();
            await makeListing(owner.id, "approved", 5);
            await makeListing(owner.id, "approved", 5);
            await expect(subscriptions.assertFeaturedQuota(pool as any, owner.id, new Date(Date.now() + 86_400_000))).rejects.toMatchObject({ code: "FEATURED_LIMIT_REACHED" });
        });

        it("does not count promotions that already ended", async () => {
            const owner = await makeUser("owner", "feat-ended");
            await subscribe(owner.id, 10, 1);
            const id = await makeListing(owner.id, "approved", 5);
            await pool.query("UPDATE properties SET featured_until = now() - interval '1 day' WHERE id = $1", [id]);
            await expect(subscriptions.assertFeaturedQuota(pool as any, owner.id, new Date(Date.now() + 86_400_000))).resolves.toBeUndefined();
        });

        it("refuses a promotion that outlasts the subscription", async () => {
            const owner = await makeUser("owner", "feat-long");
            await subscribe(owner.id, 10, 2, 10);
            await expect(subscriptions.assertFeaturedQuota(pool as any, owner.id, new Date(Date.now() + 20 * 86_400_000)))
                .rejects.toMatchObject({ status: 400, code: "PROMOTION_EXCEEDS_SUBSCRIPTION" });
        });
    });
});
