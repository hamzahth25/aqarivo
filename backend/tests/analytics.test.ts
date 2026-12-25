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
        await pool.query("DELETE FROM payments WHERE subscription_id IN (SELECT id FROM subscriptions WHERE owner_id = ANY($1))", [userIds]);
        await pool.query("DELETE FROM subscriptions WHERE owner_id = ANY($1)", [userIds]);
        await pool.query(`DELETE FROM reports WHERE property_id IN (${owned})`, [userIds]);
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

    /**
     * Platform statistics (AQR-64). Every row is dated in March 2001, so rows from other test files (which are all "now")
     * can never fall inside the window and the period figures can be compared exactly.
     */
    describe("admin platform statistics", () => {
        const WINDOW = "from=2001-03-01&to=2001-03-05";
        let admin: { id: number; token: string };

        async function at(sql: string, params: unknown[]) {
            await pool.query(sql, params);
        }

        beforeAll(async () => {
            admin = await makeUser("admin", "stats-admin");
            const owner1 = await makeUser("owner", "stats-o1");
            const owner2 = await makeUser("owner", "stats-o2");
            const cust = await makeUser("customer", "stats-c1");
            const cust2 = await makeUser("customer", "stats-c2");
            const cust3 = await makeUser("customer", "stats-c3");
            const outside = await makeUser("customer", "stats-out");
            await at("UPDATE users SET created_at = '2001-03-02 12:00Z' WHERE id = ANY($1)", [[owner1.id, cust.id]]);
            await at("UPDATE users SET created_at = '2001-03-05 23:59:59Z', status = 'suspended' WHERE id = $1", [cust2.id]);
            await at("UPDATE users SET created_at = '2001-03-06 00:00:00Z' WHERE id = $1", [cust3.id]); // first instant after the window
            await at("UPDATE users SET created_at = '2001-02-28 23:59:59Z' WHERE id = ANY($1)", [[outside.id, owner2.id]]);

            const approved = await makeListing(owner1.id, "stats-a");
            const pending = await makeListing(owner1.id, "stats-p", "pending");
            const old = await makeListing(owner2.id, "stats-old");
            await at("UPDATE properties SET created_at = '2001-03-03 08:00Z' WHERE id = ANY($1)", [[approved, pending]]);
            await at("UPDATE properties SET created_at = '2001-01-01Z' WHERE id = $1", [old]);

            const view = (id: number, when: string, n: number) =>
                at(`INSERT INTO property_views (property_id, viewed_at) SELECT $1, $2::timestamptz FROM generate_series(1, $3)`, [id, when, n]);
            await view(approved, "2001-03-03 10:00Z", 3);
            await view(approved, "2001-03-05 23:59:59Z", 1);
            await view(approved, "2001-03-06 00:00:00Z", 2); // outside
            await view(old, "2001-02-28 23:59:59Z", 4); // outside

            const plan = async (code: string) => (await pool.query<{ id: number }>("SELECT id FROM subscription_plans WHERE code = $1", [code])).rows[0].id;
            const sub = async (ownerId: number, code: string, price: number, start: string) =>
                (await pool.query<{ id: number }>(
                    `INSERT INTO subscriptions (owner_id, plan_id, price, currency, duration_days, listing_limit, featured_limit, status, starts_at, ends_at, created_at)
                     VALUES ($1, $2, $3, 'USD', 30, 15, 3, 'expired', $4::timestamptz, $4::timestamptz + interval '30 days', $4::timestamptz) RETURNING id`,
                    [ownerId, await plan(code), price, start]
                )).rows[0].id;
            const pay = (subId: number, status: string, amount: number, when: string, key: string) =>
                at(
                    `INSERT INTO payments (subscription_id, checkout_session_id, payment_intent_id, amount, currency, status, paid_at, created_at)
                     VALUES ($1, $2, $2, $3, 'USD', $4::varchar, CASE WHEN $4::varchar IN ('paid','refunded') THEN $5::timestamptz END, $5::timestamptz)`,
                    [subId, `${tag}-${key}`, amount, status, when]
                );
            await pay(await sub(owner1.id, "premium", 19, "2001-03-04 09:00Z"), "paid", 19, "2001-03-04 09:00Z", "p1");
            await pay(await sub(owner2.id, "agency", 49, "2001-03-04 15:00Z"), "paid", 49, "2001-03-04 15:00Z", "p2");
            await pay(await sub(owner1.id, "premium", 19, "2001-03-02 09:00Z"), "failed", 19, "2001-03-02 09:00Z", "p3");
            await pay(await sub(owner2.id, "premium", 19, "2001-03-10 09:00Z"), "paid", 19, "2001-03-10 09:00Z", "p4"); // outside

            const report = (reporterId: number, status: string, when: string) =>
                at(
                    `INSERT INTO reports (property_id, reporter_id, reason, status, reviewed_by, reviewed_at, created_at)
                     VALUES ($1, $2, 'spam', $3::varchar, CASE WHEN $3::varchar IN ('resolved','dismissed') THEN $5::int END,
                             CASE WHEN $3::varchar IN ('resolved','dismissed') THEN $4::timestamptz END, $4::timestamptz)`,
                    [approved, reporterId, status, when, admin.id]
                );
            await report(cust.id, "pending", "2001-03-03 10:00Z");
            await report(cust2.id, "resolved", "2001-03-03 11:00Z");
            await report(outside.id, "pending", "2001-02-20 10:00Z"); // outside
        });

        it("is for admins only and never cached", async () => {
            expect((await call(`/admin/analytics?${WINDOW}`)).status).toBe(401);
            for (const role of ["owner", "customer"] as const) {
                expect((await call(`/admin/analytics?${WINDOW}`, (await makeUser(role, `stats-${role}`)).token)).status).toBe(403);
            }
            const ok = await call(`/admin/analytics?${WINDOW}`, admin.token);
            expect(ok.status).toBe(200);
            expect(ok.headers.get("cache-control")).toBe("private, no-store");
        });

        it("rejects bad dates and ranges", async () => {
            for (const query of ["from=nope", "to=2001-13-40", "from=2001-02-30", "from=2001-03-05&to=2001-03-01", "from=1999-01-01&to=2001-03-01"]) {
                const result = await call(`/admin/analytics?${query}`, admin.token);
                expect(result.status, query).toBe(400);
            }
        });

        it("counts exactly what happened inside the window, to the second", async () => {
            const { data } = (await call(`/admin/analytics?${WINDOW}`, admin.token)).body;
            expect(data.period).toEqual({ from: "2001-03-01", to: "2001-03-05", days: 5 });
            expect(data.users.new_in_period).toBe(3); // owner1, cust, cust2 (23:59:59 on the last day); the 00:00:00 next-day user is out
            expect(data.listings.new_in_period).toBe(2);
            expect(data.reports.new_in_period).toBe(2);
            expect(data.views.in_period).toBe(4);
            expect(data.payments.paid_in_period).toBe(2);
            expect(data.payments.revenue_in_period).toBe(68);
            expect(data.payments.failed_in_period).toBe(1);
            expect(data.subscriptions.started_in_period).toBe(3);
            expect(data.metric).toMatchObject({ views: "view events", unique_visitors: false, currency: "USD" });
        });

        it("returns one row per day, zero-filled, that adds up to the period totals", async () => {
            const { data } = (await call(`/admin/analytics?${WINDOW}`, admin.token)).body;
            expect(data.daily.map((d: any) => d.date)).toEqual(["2001-03-01", "2001-03-02", "2001-03-03", "2001-03-04", "2001-03-05"]);
            expect(data.daily.map((d: any) => d.views)).toEqual([0, 0, 3, 0, 1]);
            expect(data.daily.map((d: any) => d.new_users)).toEqual([0, 2, 0, 0, 1]);
            expect(data.daily.map((d: any) => d.revenue)).toEqual([0, 0, 0, 68, 0]);
            const sum = (key: string) => data.daily.reduce((n: number, d: any) => n + d[key], 0);
            expect(sum("views")).toBe(data.views.in_period);
            expect(sum("new_users")).toBe(data.users.new_in_period);
            expect(sum("new_listings")).toBe(data.listings.new_in_period);
            expect(sum("revenue")).toBe(data.payments.revenue_in_period);
        });

        it("keeps the live figures consistent with each other", async () => {
            const { data } = (await call(`/admin/analytics?${WINDOW}`, admin.token)).body;
            const total = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
            expect(total(data.listings.by_status)).toBe(data.listings.total);
            expect(total(data.reports.by_status)).toBe(data.reports.total);
            expect(data.users.customers + data.users.owners + data.users.admins).toBe(data.users.total);
            expect(data.reports.open).toBe(data.reports.by_status.pending + data.reports.by_status.reviewing);
            expect(data.users.total).toBeGreaterThanOrEqual(7);
            expect(data.users.suspended).toBeGreaterThanOrEqual(1);
        });

        it("defaults to the last 30 days", async () => {
            const { data } = (await call("/admin/analytics", admin.token)).body;
            expect(data.period.days).toBe(30);
            expect(data.daily).toHaveLength(30);
        });
    });

    describe("admin payments list", () => {
        it("is for admins only", async () => {
            expect((await call("/admin/payments")).status).toBe(401);
            expect((await call("/admin/payments", (await makeUser("owner", "pay-owner")).token)).status).toBe(403);
        });

        it("lists payments with the payer and plan, filters by status and paginates", async () => {
            const admin = await makeUser("admin", "pay-admin");
            const all = await call("/admin/payments?limit=2", admin.token);
            expect(all.status).toBe(200);
            expect(all.body.data.length).toBeLessThanOrEqual(2);
            expect(all.body.meta.total_pages).toBe(Math.max(1, Math.ceil(all.body.meta.total / 2)));
            for (const row of all.body.data) {
                expect(row).toHaveProperty("owner_email");
                expect(row).toHaveProperty("plan_name");
                expect(JSON.stringify(row)).not.toMatch(/card|secret/i);
            }
            const failed = await call("/admin/payments?status=failed&limit=100", admin.token);
            expect(failed.body.data.every((r: any) => r.status === "failed")).toBe(true);
            expect((await call("/admin/payments?status=bogus", admin.token)).status).toBe(400);
            expect((await call("/admin/payments?limit=1000", admin.token)).status).toBe(400);
        });
    });
});
