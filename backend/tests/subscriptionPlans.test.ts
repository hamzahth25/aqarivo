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
    .query("SELECT 1 FROM subscription_plans LIMIT 1")
    .then(() => true)
    .catch(() => false);

/** Admin plan management and the public pricing list (AQR-57). */
describe.skipIf(!dbReady)("subscription plans API (database)", () => {
    const tag = `sp${Date.now()}`;
    const AR = "خطة";
    const userIds: number[] = [];
    let server: Server;
    let base: string;
    let admin: string;
    let owner: string;

    async function makeUser(role: "owner" | "admin") {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, 'not-a-real-hash', $3) RETURNING id`,
            [`${tag} ${role}`, `${tag}-${role}@test.local`, role]
        );
        userIds.push(rows[0].id);
        return jwt.sign({ sub: String(rows[0].id) }, env.JWT_SECRET, { algorithm: "HS256" });
    }

    async function call(method: string, path: string, token?: string, body?: unknown) {
        const response = await fetch(`${base}/api/v1${path}`, {
            method,
            headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        return { status: response.status, body: (await response.json()) as any };
    }

    const plan = (over: object = {}) => ({
        code: `${tag}-plan`, nameEn: `${tag} Plan`, nameAr: AR, price: 25, durationDays: 30, listingLimit: 10, featuredLimit: 2, ...over,
    });

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        admin = await makeUser("admin");
        owner = await makeUser("owner");
    });

    afterAll(async () => {
        await pool.query("DELETE FROM subscription_plans WHERE code LIKE $1", [`${tag}%`]);
        await pool.query("DELETE FROM users WHERE id = ANY($1)", [userIds]);
        await new Promise((resolve) => server.close(resolve));
        await pool.end();
    });

    describe("access", () => {
        it("shows active plans to anyone, cheapest first, with numeric prices", async () => {
            const result = await call("GET", "/subscription-plans");
            expect(result.status).toBe(200);
            const codes = result.body.data.map((p: any) => p.code);
            expect(codes).toEqual(expect.arrayContaining(["free", "premium", "agency"]));
            expect(typeof result.body.data[0].price).toBe("number");
            const prices = result.body.data.map((p: any) => p.price);
            expect(prices).toEqual([...prices].sort((a, b) => a - b));
        });

        it("keeps management for admins only", async () => {
            for (const [method, path] of [["GET", "/admin/subscription-plans"], ["POST", "/admin/subscription-plans"], ["PATCH", "/admin/subscription-plans/1"]]) {
                const body = method === "GET" ? undefined : plan();
                expect((await call(method, path, undefined, body)).status).toBe(401);
                expect((await call(method, path, owner, body)).status).toBe(403);
            }
        });

        it("lists every plan for admins with subscriber counts", async () => {
            const result = await call("GET", "/admin/subscription-plans", admin);
            expect(result.status).toBe(200);
            expect(typeof result.body.data[0].subscriber_count).toBe("number");
        });
    });

    describe("managing plans", () => {
        let id: number;

        it("creates a plan", async () => {
            const result = await call("POST", "/admin/subscription-plans", admin, plan());
            expect(result.status).toBe(201);
            expect(result.body.data).toMatchObject({ code: `${tag}-plan`, price: 25, listing_limit: 10, featured_limit: 2, currency: "USD", is_active: true });
            id = result.body.data.id;
        });

        it("rejects a duplicate code, or the same name in other case", async () => {
            expect((await call("POST", "/admin/subscription-plans", admin, plan())).status).toBe(409);
            const sameName = await call("POST", "/admin/subscription-plans", admin, plan({ code: `${tag}-other`, nameEn: `${tag} PLAN` }));
            expect(sameName.status).toBe(409);
        });

        it("will not create a second free plan", async () => {
            expect((await call("POST", "/admin/subscription-plans", admin, plan({ code: "FREE", nameEn: `${tag} F` }))).status).toBe(409);
        });

        it("validates the fields", async () => {
            const bad = [
                plan({ code: "Bad Code!" }), plan({ price: -1 }), plan({ price: 1.234 }), plan({ price: 1e9 }),
                plan({ listingLimit: 0 }), plan({ listingLimit: 2.5 }), plan({ durationDays: 0 }), plan({ featuredLimit: -1 }),
                plan({ nameAr: "English" }), plan({ price: "25" }),
            ];
            for (const body of bad) expect((await call("POST", "/admin/subscription-plans", admin, body)).status).toBe(400);
        });

        it("rejects more featured placements than listings", async () => {
            const result = await call("POST", "/admin/subscription-plans", admin, plan({ code: `${tag}-x`, nameEn: `${tag} X`, listingLimit: 3, featuredLimit: 4 }));
            expect(result.status).toBe(400);
            expect(result.body.code).toBe("INVALID_LIMITS");
        });

        it("updates a plan and keeps the code", async () => {
            const result = await call("PATCH", `/admin/subscription-plans/${id}`, admin, { price: 30, listingLimit: 20, code: "hacked" });
            expect(result.status).toBe(200);
            expect(result.body.data).toMatchObject({ code: `${tag}-plan`, price: 30, listing_limit: 20 });
        });

        it("checks the limits against the stored values on update", async () => {
            const result = await call("PATCH", `/admin/subscription-plans/${id}`, admin, { listingLimit: 1 });
            expect(result.status).toBe(400);
            expect(result.body.code).toBe("INVALID_LIMITS");
        });

        it("refuses an empty update and an unknown plan", async () => {
            expect((await call("PATCH", `/admin/subscription-plans/${id}`, admin, {})).status).toBe(400);
            expect((await call("PATCH", "/admin/subscription-plans/2147483647", admin, { price: 1 })).status).toBe(404);
        });

        it("deactivates a plan so it leaves the public list but stays in the admin list", async () => {
            expect((await call("PATCH", `/admin/subscription-plans/${id}`, admin, { isActive: false })).status).toBe(200);
            const pub = await call("GET", "/subscription-plans");
            expect(pub.body.data.some((p: any) => p.id === id)).toBe(false);
            const all = await call("GET", "/admin/subscription-plans", admin);
            expect(all.body.data.some((p: any) => p.id === id)).toBe(true);
        });

        it("protects the free plan", async () => {
            const { rows } = await pool.query("SELECT id FROM subscription_plans WHERE code = 'free'");
            const off = await call("PATCH", `/admin/subscription-plans/${rows[0].id}`, admin, { isActive: false });
            expect(off.status).toBe(400);
            expect(off.body.code).toBe("FREE_PLAN_LOCKED");
            expect((await call("PATCH", `/admin/subscription-plans/${rows[0].id}`, admin, { price: 5 })).status).toBe(400);
        });
    });
});
