import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";

import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Pin the test database BEFORE anything that opens a connection is loaded.
process.env.POSTGRES_DB = "aqarivo_test";

const { pool } = await import("../src/config/database");
const { env } = await import("../src/config/env");
const { default: app } = await import("../src/app");

const dbReady = await pool
    .query("SELECT 1 FROM users LIMIT 1")
    .then(() => true)
    .catch(() => false);

type Method = "GET" | "POST" | "PATCH" | "DELETE";
type Route = [Method, string];

/** Every business and admin route (AQR-66). A new protected route belongs in one of these lists. */
const ADMIN_ROUTES: Route[] = [
    ["GET", "/admin/users"], ["PATCH", "/admin/users/1/status"],
    ["GET", "/admin/properties"], ["GET", "/admin/properties/1"], ["PATCH", "/admin/properties/1/moderation"],
    ["GET", "/admin/reports"], ["PATCH", "/admin/reports/1"],
    ...["countries", "cities", "property-types", "amenities"].flatMap((kind): Route[] => [
        ["GET", `/admin/${kind}`], ["POST", `/admin/${kind}`], ["PATCH", `/admin/${kind}/1`], ["DELETE", `/admin/${kind}/1`],
    ]),
    ["GET", "/admin/subscription-plans"], ["POST", "/admin/subscription-plans"], ["PATCH", "/admin/subscription-plans/1"],
    ["GET", "/admin/payments"], ["GET", "/admin/analytics"],
];
const OWNER_ROUTES: Route[] = [
    ["GET", "/subscriptions/me"], ["POST", "/subscriptions/checkout"], ["GET", "/payments"],
    ["GET", "/featured-properties/mine"], ["POST", "/featured-properties"], ["DELETE", "/featured-properties/1"],
    ["GET", "/owner/analytics"],
    ["GET", "/properties/mine"], ["GET", "/properties/mine/summary"], ["GET", "/properties/mine/1"], ["GET", "/properties/mine/1/price-history"],
    ["POST", "/properties"], ["PUT", "/properties/1"], ["DELETE", "/properties/1"], ["PATCH", "/properties/1/availability"],
    ["POST", "/properties/1/submit"], ["POST", "/properties/1/images"], ["PATCH", "/properties/1/images/order"],
    ["PATCH", "/properties/1/images/1/cover"], ["DELETE", "/properties/1/images/1"],
];
const CUSTOMER_ROUTES: Route[] = [
    ["GET", "/favorites"], ["GET", "/favorites/ids"], ["PUT", "/favorites/1"], ["DELETE", "/favorites/1"],
    ["GET", "/saved-searches"], ["POST", "/saved-searches"], ["PATCH", "/saved-searches/1"], ["DELETE", "/saved-searches/1"],
    ["POST", "/appointments"], ["POST", "/conversations"],
];
const CUSTOMER_AND_OWNER_ROUTES: Route[] = [
    ["GET", "/appointments"], ["PATCH", "/appointments/1"], ["GET", "/conversations"],
    ["GET", "/conversations/1/messages"], ["POST", "/conversations/1/messages"], ["PATCH", "/conversations/1/read"],
];
const SIGNED_IN_ROUTES: Route[] = [
    ["POST", "/reports"],
    ["GET", "/notifications"], ["GET", "/notifications/unread"], ["PATCH", "/notifications"], ["PATCH", "/notifications/1"],
];

const ALL = [...ADMIN_ROUTES, ...OWNER_ROUTES, ...CUSTOMER_ROUTES, ...CUSTOMER_AND_OWNER_ROUTES, ...SIGNED_IN_ROUTES];
const writes = (routes: Route[]) => routes.filter(([method]) => method !== "GET");

describe.skipIf(!dbReady)("security (database)", () => {
    const tag = `sec${Date.now()}`;
    const users: Record<string, { id: number; token: string }> = {};
    let server: Server;
    let base: string;

    async function makeUser(name: string, role: string, status = "active") {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role, status) VALUES ($1, $2, 'not-a-real-hash', $3, $4) RETURNING id`,
            [`${tag} ${name}`, `${tag}-${name}@test.local`, role, status]
        );
        users[name] = { id: rows[0].id, token: jwt.sign({ sub: String(rows[0].id) }, env.JWT_SECRET, { algorithm: "HS256" }) };
    }

    const send = (method: string, path: string, headers: Record<string, string> = {}, body?: string) =>
        fetch(`${base}/api/v1${path}`, {
            method,
            headers: { ...(method === "GET" ? {} : { "Content-Type": "application/json" }), ...headers },
            body: method === "GET" ? undefined : (body ?? "{}"),
        });

    /** The status of each route, so a failure names the route that is wrong. */
    async function statuses(routes: Route[], headers: Record<string, string>) {
        const result: Record<string, number> = {};
        for (const [method, path] of routes) result[`${method} ${path}`] = (await send(method, path, headers)).status;
        return result;
    }
    const all = (routes: Route[], status: number) => Object.fromEntries(routes.map(([m, p]) => [`${m} ${p}`, status]));
    const bearer = (name: string) => ({ Authorization: `Bearer ${users[name].token}` });

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        await makeUser("customer", "customer");
        await makeUser("owner", "owner");
        await makeUser("admin", "admin");
        await makeUser("suspended-owner", "owner", "suspended");
        await makeUser("suspended-admin", "admin", "suspended");
    });

    afterAll(async () => {
        await pool.query("DELETE FROM users WHERE email LIKE $1", [`${tag}-%`]);
        await new Promise((done) => server.close(done));
        await pool.end();
    });

    describe("access control on every route", () => {
        it("refuses anyone who is not signed in", async () => {
            expect(await statuses(ALL, {})).toEqual(all(ALL, 401));
        });

        it("refuses a forged token", async () => {
            const forged = jwt.sign({ sub: String(users.admin.id) }, "x".repeat(40), { algorithm: "HS256" });
            expect(await statuses(ALL, { Authorization: `Bearer ${forged}` })).toEqual(all(ALL, 401));
        });

        it("keeps admin routes for admins only", async () => {
            for (const role of ["customer", "owner"]) {
                expect(await statuses(ADMIN_ROUTES, bearer(role))).toEqual(all(ADMIN_ROUTES, 403));
            }
        });

        it("keeps owner routes for owners only", async () => {
            for (const role of ["customer", "admin"]) {
                expect(await statuses(OWNER_ROUTES, bearer(role))).toEqual(all(OWNER_ROUTES, 403));
            }
        });

        it("keeps customer routes for customers only", async () => {
            for (const role of ["owner", "admin"]) {
                expect(await statuses(CUSTOMER_ROUTES, bearer(role))).toEqual(all(CUSTOMER_ROUTES, 403));
            }
            expect(await statuses(CUSTOMER_AND_OWNER_ROUTES, bearer("admin"))).toEqual(all(CUSTOMER_AND_OWNER_ROUTES, 403));
        });

        it("refuses suspended accounts everywhere", async () => {
            expect(await statuses(ALL, bearer("suspended-admin"))).toEqual(all(ALL, 403));
            expect(await statuses(OWNER_ROUTES, bearer("suspended-owner"))).toEqual(all(OWNER_ROUTES, 403));
        });
    });

    describe("CSRF: a signed-in browser cookie alone cannot change anything", () => {
        const cases: [string, Route[]][] = [
            ["admin", writes(ADMIN_ROUTES)],
            ["owner", writes([...OWNER_ROUTES, ...CUSTOMER_AND_OWNER_ROUTES, ...SIGNED_IN_ROUTES])],
            ["customer", writes(CUSTOMER_ROUTES)],
        ];

        it.each(cases)("refuses %s writes without the token header", async (role, routes) => {
            const headers = { Cookie: `accessToken=${users[role].token}` };
            expect(await statuses(routes, headers)).toEqual(all(routes, 403));
        });

        it.each(cases)("refuses %s writes with a made-up token", async (role, routes) => {
            const headers = { Cookie: `accessToken=${users[role].token}; csrfToken=made-up`, "X-CSRF-Token": "made-up" };
            expect(await statuses(routes, headers)).toEqual(all(routes, 403));
        });
    });

    describe("HTTP hardening", () => {
        it("sends security headers and does not name the framework", async () => {
            const { headers } = await send("GET", "/health");
            expect(headers.get("content-security-policy")).toBeTruthy();
            expect(headers.get("strict-transport-security")).toBeTruthy();
            expect(headers.get("x-content-type-options")).toBe("nosniff");
            expect(headers.get("x-powered-by")).toBeNull();
        });

        it("lets only the configured frontend read responses from a browser", async () => {
            const { headers } = await send("GET", "/health", { Origin: "https://evil.example" });
            expect(headers.get("access-control-allow-origin")).toBe(env.FRONTEND_ORIGIN);
        });

        it("answers bad input with a client error that reveals no internals", async () => {
            const broken = await send("POST", "/auth/login", {}, "{not json");
            expect(broken.status).toBe(400);
            const huge = await send("POST", "/auth/login", {}, JSON.stringify({ email: "a".repeat(1_100_000) }));
            expect(huge.status).toBe(413);
            for (const response of [broken, huge]) expect(await response.text()).not.toMatch(/node_modules|at \w+ \(/);
        });

        it("refuses a Stripe webhook without a valid signature", async () => {
            const result = await send("POST", "/payments/webhook", { "Stripe-Signature": "t=1,v1=bad" });
            expect([400, 503]).toContain(result.status); // 503 when Stripe is not configured at all
        });
    });

    describe("serving the website in a deployment", () => {
        let site: string;
        let web: Server;
        let url: string;
        const script = "document.title = 'x';";

        beforeAll(async () => {
            site = mkdtempSync(join(tmpdir(), "aqarivo-site-"));
            mkdirSync(join(site, "assets"));
            writeFileSync(join(site, "index.html"), `<div id="root"></div><script>${script}</script>`);
            writeFileSync(join(site, "service-worker.js"), "// worker");
            writeFileSync(join(site, "assets", "app-abc123.js"), "// app");
            vi.resetModules();
            vi.stubEnv("FRONTEND_DIST", site);
            const fresh = await import("../src/app");
            web = fresh.default.listen(0);
            url = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
        });

        afterAll(async () => {
            vi.unstubAllEnvs();
            await new Promise((done) => web.close(done));
            rmSync(site, { recursive: true, force: true });
        });

        it("answers page addresses with the app and allows only its own inline script", async () => {
            for (const path of ["/", "/admin/analytics"]) {
                const response = await fetch(url + path);
                expect(response.status).toBe(200);
                expect(await response.text()).toContain('id="root"');
                const hash = createHash("sha256").update(script).digest("base64");
                expect(response.headers.get("content-security-policy")).toContain(`script-src 'self' 'sha256-${hash}'`);
            }
        });

        it("caches hashed assets but never the service worker", async () => {
            expect((await fetch(`${url}/assets/app-abc123.js`)).headers.get("cache-control")).toContain("immutable");
            expect((await fetch(`${url}/service-worker.js`)).headers.get("cache-control")).toBe("no-cache");
        });

        it("does not turn missing files or API addresses into pages", async () => {
            for (const path of ["/api/v1/nothing", "/missing.js", "/uploads/missing"]) {
                const response = await fetch(url + path);
                expect(response.status, path).toBe(404);
                expect(await response.text()).not.toContain('id="root"');
            }
        });
    });

    describe("secrets", () => {
        it("refuses to start with a live Stripe key", async () => {
            vi.resetModules();
            vi.stubEnv("STRIPE_SECRET_KEY", ["sk", "live", "0000000000000000"].join("_"));
            await expect(import("../src/config/env")).rejects.toThrow(/STRIPE_SECRET_KEY/);
            vi.unstubAllEnvs();
        });

        it("has no key or .env file in the files git tracks", () => {
            const root = resolve(__dirname, "../..");
            const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf-8" }).split("\0").filter(Boolean);
            expect(tracked.filter((file) => /(^|\/)\.env($|\.(?!example$))/.test(file))).toEqual([]);
            const key = /sk_(test|live)_[A-Za-z0-9]{20,}|whsec_[A-Za-z0-9]{20,}|BEGIN [A-Z ]*PRIVATE KEY/;
            const leaking = tracked.filter((file) => !/\.(png|jpg|ico|woff2?)$/.test(file)).filter((file) => {
                try { return key.test(readFileSync(resolve(root, file), "utf-8")); } catch { return false; }
            });
            expect(leaking).toEqual([]);
        });
    });
});
