import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Pin the test database BEFORE anything that opens a connection is loaded.
process.env.POSTGRES_DB = "aqarivo_test";

const { pool } = await import("../src/config/database");
const { env } = await import("../src/config/env");
const { default: app } = await import("../src/app");

const dbReady = await pool
    .query("SELECT 1 FROM property_views LIMIT 1")
    .then(() => true)
    .catch(() => false);

/** Owner analytics: counts of view events, private to the listing owner (AQR-63). */
describe.skipIf(!dbReady)("owner analytics API (database)", () => {
    const tag = `an${Date.now()}`;
    const userIds: number[] = [];
    let server: Server;
    let base: string;
    let adminId: number;

    async function makeUser(role: "owner" | "customer" | "admin", name: string) {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, 'not-a-real-hash', $3) RETURNING id`,
            [`${tag} ${name}`, `${tag}-${name}@test.local`, role]
        );
        userIds.push(rows[0].id);
        return { id: rows[0].id, token: jwt.sign({ sub: String(rows[0].id) }, env.JWT_SECRET, { algorithm: "HS256" }) };
    }

    async function makeListing(ownerId: number, title: string, status = "approved") {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO properties (owner_id, city_id, property_type_id, title, description, listing_type, price, currency, area_sqm,
                    address, status, reviewed_by, reviewed_at)
             SELECT $1, (SELECT min(id) FROM cities), (SELECT min(id) FROM property_types), $2, 'Test', 'sale', 1000, 'USD', 50, 'Addr',
                    $3::varchar, $4::int, CASE WHEN $4::int IS NULL THEN NULL ELSE now() END
             RETURNING id`,
            [ownerId, `${tag} ${title}`, status, status === "approved" ? adminId : null]
        );
        return rows[0].id;
    }

    /** Adds view rows `daysAgo` days back (0 = now), optionally by a signed-in viewer. */
    async function addViews(propertyId: number, count: number, daysAgo = 0, viewerId: number | null = null) {
        await pool.query(
            `INSERT INTO property_views (property_id, user_id, viewed_at)
             SELECT $1, $2, now() - make_interval(days => $3::int) - make_interval(secs => g) FROM generate_series(1, $4) g`,
            [propertyId, viewerId, daysAgo, count]
        );
    }

    async function call(path: string, token?: string) {
        const response = await fetch(`${base}/api/v1${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        return { status: response.status, headers: response.headers, body: (await response.json()) as any };
    }

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        adminId = (await makeUser("admin", "admin")).id;
    });

    afterAll(async () => {
        const owned = "SELECT id FROM properties WHERE owner_id = ANY($1)";
        await pool.query(`DELETE FROM property_views WHERE property_id IN (${owned})`, [userIds]);
        await pool.query(`DELETE FROM property_price_history WHERE property_id IN (${owned})`, [userIds]);
        await pool.query("DELETE FROM properties WHERE owner_id = ANY($1)", [userIds]);
        await pool.query("DELETE FROM users WHERE id = ANY($1)", [userIds]);
        await new Promise((resolve) => server.close(resolve));
        await pool.end();
    });

    describe("access", () => {
        it("needs a signed-in owner", async () => {
            expect((await call("/owner/analytics")).status).toBe(401);
            expect((await call("/owner/analytics", (await makeUser("customer", "cust")).token)).status).toBe(403);
            expect((await call("/owner/analytics", (await makeUser("admin", "adm")).token)).status).toBe(403);
        });

        it("is never cached, since it is private", async () => {
            const owner = await makeUser("owner", "cache");
            const result = await call("/owner/analytics", owner.token);
            expect(result.headers.get("cache-control")).toBe("private, no-store");
        });
    });

    describe("what is counted", () => {
        it("counts view events, not people: one viewer opening a listing 5 times is 5 views", async () => {
            const owner = await makeUser("owner", "events");
            const viewer = await makeUser("customer", "viewer");
            const id = await makeListing(owner.id, "events");
            await addViews(id, 5, 0, viewer.id);
            await addViews(id, 3, 0, null);

            const { body } = await call("/owner/analytics", owner.token);
            expect(body.data.totals.views_period).toBe(8);
            expect(body.data.totals.views_all_time).toBe(8);
            expect(body.data.listings[0]).toMatchObject({ id, views_period: 8, views_total: 8 });
            expect(body.data.metric).toEqual({ name: "views", counts: "view events", unique_visitors: false });
        });

        it("does not expose who viewed", async () => {
            const owner = await makeUser("owner", "who");
            const viewer = await makeUser("customer", "who-viewer");
            const id = await makeListing(owner.id, "who");
            await addViews(id, 2, 0, viewer.id);
            const text = JSON.stringify((await call("/owner/analytics", owner.token)).body);
            expect(text).not.toContain("user_id");
            expect(text).not.toContain("@test.local");
        });

        it("only counts the owner's own listings, never another owner's", async () => {
            const owner = await makeUser("owner", "mine");
            const other = await makeUser("owner", "theirs");
            const mine = await makeListing(owner.id, "mine");
            const theirs = await makeListing(other.id, "theirs");
            await addViews(mine, 4);
            await addViews(theirs, 50);

            const { body } = await call("/owner/analytics", owner.token);
            expect(body.data.totals.views_period).toBe(4);
            expect(body.data.listings.map((l: any) => l.id)).toEqual([mine]);
            expect(body.data.daily.reduce((s: number, d: any) => s + d.views, 0)).toBe(4);
        });

        it("returns a zero for an owner with no listings or views", async () => {
            const owner = await makeUser("owner", "empty");
            const { status, body } = await call("/owner/analytics", owner.token);
            expect(status).toBe(200);
            expect(body.data.totals).toEqual({ views_period: 0, views_all_time: 0, listings: 0 });
            expect(body.data.daily).toHaveLength(30);
            expect(body.data.daily.every((d: any) => d.views === 0)).toBe(true);
        });

        it("leaves drafts out of the listing table", async () => {
            const owner = await makeUser("owner", "draft");
            await makeListing(owner.id, "draft", "draft");
            const live = await makeListing(owner.id, "live");
            const { body } = await call("/owner/analytics", owner.token);
            expect(body.data.listings.map((l: any) => l.id)).toEqual([live]);
        });
    });

    describe("the period", () => {
        it("gives one row for every day, oldest first, with empty days at zero", async () => {
            const owner = await makeUser("owner", "daily");
            const id = await makeListing(owner.id, "daily");
            await addViews(id, 2, 0);
            await addViews(id, 3, 2);

            for (const days of [7, 30, 90]) {
                const { body } = await call(`/owner/analytics?days=${days}`, owner.token);
                const daily = body.data.daily;
                expect(daily).toHaveLength(days);
                expect(daily.map((d: any) => d.date)).toEqual([...daily.map((d: any) => d.date)].sort());
                expect(new Set(daily.map((d: any) => d.date)).size).toBe(days);
                expect(daily.reduce((s: number, d: any) => s + d.views, 0)).toBe(5);
                expect(body.data.period).toMatchObject({ days, from: daily[0].date, to: daily[days - 1].date });
            }
        });

        it("keeps older views out of a short period but in the all-time total", async () => {
            const owner = await makeUser("owner", "window");
            const id = await makeListing(owner.id, "window");
            await addViews(id, 2, 1);
            await addViews(id, 5, 40);
            await addViews(id, 7, 200);

            const week = (await call("/owner/analytics?days=7", owner.token)).body.data;
            const month = (await call("/owner/analytics?days=30", owner.token)).body.data;
            const quarter = (await call("/owner/analytics?days=90", owner.token)).body.data;
            expect([week.totals.views_period, month.totals.views_period, quarter.totals.views_period]).toEqual([2, 2, 7]);
            expect(week.totals.views_all_time).toBe(14);
            expect(week.listings[0]).toMatchObject({ views_period: 2, views_total: 14 });
        });

        it("rejects unsupported periods", async () => {
            const owner = await makeUser("owner", "badperiod");
            for (const days of ["0", "5", "365", "abc", "30.5"]) {
                expect((await call(`/owner/analytics?days=${days}`, owner.token)).status).toBe(400);
            }
        });
    });

    describe("one listing", () => {
        it("narrows every number to that listing", async () => {
            const owner = await makeUser("owner", "one");
            const [a, b] = [await makeListing(owner.id, "a"), await makeListing(owner.id, "b")];
            await addViews(a, 6);
            await addViews(b, 2);
            const { body } = await call(`/owner/analytics?property_id=${a}`, owner.token);
            expect(body.data.property).toEqual({ id: a, title: `${tag} a` });
            expect(body.data.totals).toEqual({ views_period: 6, views_all_time: 6, listings: 1 });
            expect(body.data.daily.reduce((s: number, d: any) => s + d.views, 0)).toBe(6);
        });

        it("treats another owner's listing, or a missing one, as not found", async () => {
            const owner = await makeUser("owner", "snoop");
            const other = await makeUser("owner", "victim");
            const theirs = await makeListing(other.id, "private");
            await addViews(theirs, 9);
            for (const id of [theirs, 2147483647]) {
                const result = await call(`/owner/analytics?property_id=${id}`, owner.token);
                expect(result.status).toBe(404);
                expect(JSON.stringify(result.body)).not.toContain("private");
            }
            expect((await call("/owner/analytics?property_id=abc", owner.token)).status).toBe(400);
        });
    });

    describe("ordering", () => {
        it("lists the most viewed listings first", async () => {
            const owner = await makeUser("owner", "order");
            const [low, high, none] = [await makeListing(owner.id, "low"), await makeListing(owner.id, "high"), await makeListing(owner.id, "none")];
            await addViews(low, 1);
            await addViews(high, 9);
            const ids = (await call("/owner/analytics", owner.token)).body.data.listings.map((l: any) => l.id);
            expect(ids).toEqual([high, low, none]);
        });
    });
});
