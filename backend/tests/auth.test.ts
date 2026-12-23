import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.POSTGRES_DB = "aqarivo_test";

const { pool } = await import("../src/config/database");
const { default: app } = await import("../src/app");
const { loginRateLimiter } = await import("../src/middlewares/login-rate-limit");
const { env } = await import("../src/config/env");

const dbReady = await pool
    .query("SELECT 1 FROM users LIMIT 1")
    .then(() => true)
    .catch(() => false);

describe.skipIf(!dbReady)("authentication API (database)", () => {
    const tag = `auth-${Date.now()}`;
    const password = "ValidPassword123!";
    let server: Server;
    let base: string;

    async function resetLoginLimiter() {
        await loginRateLimiter.resetKey("127.0.0.1");
        await loginRateLimiter.resetKey("::ffff:127.0.0.1");
        await loginRateLimiter.resetKey("::1");
    }

    function cookiesFrom(response: Response): Record<string, string> {
        const headers = response.headers as Headers & {
            getSetCookie?: () => string[];
        };
        const getSetCookie = headers.getSetCookie?.();
        const setCookies = getSetCookie?.length
            ? getSetCookie
            : (response.headers.get("set-cookie") ? [response.headers.get("set-cookie")!] : []);

        const cookies: Record<string, string> = {};
        for (const setCookie of setCookies) {
            const pair = setCookie.split(";")[0];
            const separator = pair.indexOf("=");
            if (separator >= 0) {
                cookies[pair.slice(0, separator)] = pair.slice(separator + 1);
            }
        }
        return cookies;
    }

    async function call(
        method: string,
        path: string,
        body?: unknown,
        cookies?: Record<string, string>,
        csrfToken?: string,
        bearerToken?: string
    ) {
        const cookie = cookies
            ? Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ")
            : undefined;
        const response = await fetch(`${base}/api/v1${path}`, {
            method,
            headers: {
                ...(body ? { "Content-Type": "application/json" } : {}),
                ...(cookie ? { Cookie: cookie } : {}),
                ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
                ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
        });

        return {
            status: response.status,
            body: await response.json() as any,
            headers: response.headers,
            cookies: cookiesFrom(response),
            setCookie: (() => {
                const headers = response.headers as Headers & {
                    getSetCookie?: () => string[];
                };
                const getSetCookie = headers.getSetCookie?.();
                if (getSetCookie?.length) return getSetCookie;
                const setCookie = response.headers.get("set-cookie");
                return setCookie ? [setCookie] : [];
            })(),
        };
    }

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        await resetLoginLimiter();
    });

    afterAll(async () => {
        await pool.query("DELETE FROM users WHERE email LIKE $1", [`${tag}%`]);
        await new Promise<void>((resolve) => server.close(() => resolve()));
        await pool.end();
    });

    it("registers a customer and returns no password", async () => {
        const email = `${tag}-customer@test.local`;
        const result = await call("POST", "/auth/register", {
            full_name: "Auth Customer",
            email,
            password,
            role: "customer",
        });

        expect(result.status).toBe(201);
        expect(result.body.data).toMatchObject({
            email,
            role: "customer",
        });
        expect(result.body.data.password_hash).toBeUndefined();
        expect(JSON.stringify(result.body)).not.toContain(password);
    });

    it("registers an owner", async () => {
        const email = `${tag}-owner@test.local`;
        const result = await call("POST", "/auth/register", {
            full_name: "Auth Owner",
            email,
            password,
            role: "owner",
        });

        expect(result.status).toBe(201);
        expect(result.body.data.role).toBe("owner");
    });

    it("rejects admin self-registration", async () => {
        const result = await call("POST", "/auth/register", {
            full_name: "Auth Admin",
            email: `${tag}-admin@test.local`,
            password,
            role: "admin",
        });

        expect(result.status).toBe(400);
    });

    it("rejects an invalid email", async () => {
        const result = await call("POST", "/auth/register", {
            full_name: "Invalid Email",
            email: "not-an-email",
            password,
            role: "customer",
        });

        expect(result.status).toBe(400);
    });

    it("rejects a password shorter than 10 characters", async () => {
        const result = await call("POST", "/auth/register", {
            full_name: "Short Password",
            email: `${tag}-short@test.local`,
            password: "Short123",
            role: "customer",
        });

        expect(result.status).toBe(400);
    });

    it("returns 409 for duplicate email", async () => {
        const email = `${tag}-duplicate@test.local`;
        const body = {
            full_name: "Duplicate User",
            email,
            password,
            role: "customer",
        };

        expect((await call("POST", "/auth/register", body)).status).toBe(201);
        const duplicate = await call("POST", "/auth/register", body);
        expect(duplicate.status).toBe(409);
        expect(duplicate.body.code).toBe("EMAIL_ALREADY_EXISTS");
    });

    it("normalizes email and stores an Argon2 password hash", async () => {
        const email = `${tag}-Normalized@test.local`;
        const result = await call("POST", "/auth/register", {
            full_name: "Normalized Email",
            email: `  ${email.toUpperCase()}  `,
            password,
            role: "customer",
        });

        expect(result.status).toBe(201);

        const { rows } = await pool.query<{ email: string; password_hash: string }>(
            "SELECT email, password_hash FROM users WHERE email = $1",
            [email.toLowerCase()]
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].email).toBe(email.toLowerCase());
        expect(rows[0].password_hash).toMatch(/^\$argon2/);
    });

    it("logs in with valid credentials and exposes both required cookies", async () => {
        await resetLoginLimiter();
        const email = `${tag}-customer@test.local`;
        const result = await call("POST", "/auth/login", { email, password });

        expect(result.status).toBe(200);
        expect(result.body.data).toMatchObject({
            email,
            role: "customer",
        });
        expect(result.body.data.password_hash).toBeUndefined();
        expect(JSON.stringify(result.body).toLowerCase()).not.toContain("accessToken".toLowerCase());
        expect(result.cookies.accessToken).toBeDefined();
        expect(result.cookies.csrfToken).toBeDefined();

        const accessCookie = result.setCookie.find((cookie) => cookie.startsWith("accessToken="));
        const csrfCookie = result.setCookie.find((cookie) => cookie.startsWith("csrfToken="));
        expect(accessCookie).toContain("HttpOnly");
        expect(csrfCookie).toBeDefined();
        expect(csrfCookie).not.toContain("HttpOnly");
    });

    it("rejects an invalid password with 401", async () => {
        await resetLoginLimiter();
        const result = await call("POST", "/auth/login", {
            email: `${tag}-customer@test.local`,
            password: "WrongPassword123",
        });
        expect(result.status).toBe(401);
        expect(result.body.code).toBe("INVALID_CREDENTIALS");
    });

    it("returns the same generic error for an unknown email", async () => {
        await resetLoginLimiter();
        const unknown = await call("POST", "/auth/login", {
            email: `${tag}-unknown@test.local`,
            password,
        });
        expect(unknown.status).toBe(401);
        expect(unknown.body).toEqual({
            success: false,
            message: "Invalid email or password",
            code: "INVALID_CREDENTIALS",
        });
    });

    it("suspends a user and rejects login and protected access", async () => {
        await resetLoginLimiter();
        const email = `${tag}-suspended@test.local`;
        const registered = await call("POST", "/auth/register", {
            full_name: "Suspended User",
            email,
            password,
            role: "customer",
        });
        expect(registered.status).toBe(201);
        await pool.query("UPDATE users SET status = 'suspended' WHERE email = $1", [email]);

        const login = await call("POST", "/auth/login", { email, password });
        expect(login.status).toBe(403);
        expect(login.body.code).toBe("ACCOUNT_SUSPENDED");

        const suspendedLogin = await call("POST", "/auth/login", { email, password });
        expect(suspendedLogin.status).toBe(403);
    });

    it("returns 401 for /me without authentication", async () => {
        const result = await call("GET", "/auth/me");
        expect(result.status).toBe(401);
    });

    it("returns the current user with a valid login cookie", async () => {
        await resetLoginLimiter();
        const email = `${tag}-owner@test.local`;
        const login = await call("POST", "/auth/login", { email, password });
        expect(login.status).toBe(200);

        const me = await call(
            "GET",
            "/auth/me",
            undefined,
            { accessToken: login.cookies.accessToken }
        );
        expect(me.status).toBe(200);
        expect(me.body.data.email).toBe(email);
        expect(me.body.data.password_hash).toBeUndefined();
    });

    it("prevents a suspended cookie session from accessing /me", async () => {
        await resetLoginLimiter();
        const email = `${tag}-cookie-suspended@test.local`;
        await call("POST", "/auth/register", {
            full_name: "Cookie Suspended",
            email,
            password,
            role: "customer",
        });
        const login = await call("POST", "/auth/login", { email, password });
        expect(login.status).toBe(200);
        await pool.query("UPDATE users SET status = 'suspended' WHERE email = $1", [email]);

        const me = await call(
            "GET",
            "/auth/me",
            undefined,
            { accessToken: login.cookies.accessToken }
        );
        expect(me.status).toBe(403);
        expect(me.body.code).toBe("ACCOUNT_SUSPENDED");
    });

    it("rejects logout without CSRF, mismatched CSRF, and accepts matching CSRF", async () => {
        await resetLoginLimiter();
        const email = `${tag}-logout@test.local`;
        await call("POST", "/auth/register", {
            full_name: "Logout User",
            email,
            password,
            role: "customer",
        });
        const login = await call("POST", "/auth/login", { email, password });
        expect(login.status).toBe(200);

        const authCookies = {
            accessToken: login.cookies.accessToken,
            csrfToken: login.cookies.csrfToken,
        };

        const missing = await call("POST", "/auth/logout", undefined, authCookies);
        expect(missing.status).toBe(403);

        const mismatched = await call(
            "POST",
            "/auth/logout",
            undefined,
            authCookies,
            "mismatched-token"
        );
        expect(mismatched.status).toBe(403);
        expect(mismatched.body.code).toBe("CSRF_TOKEN_MISMATCH");

        const valid = await call(
            "POST",
            "/auth/logout",
            undefined,
            authCookies,
            login.cookies.csrfToken
        );
        expect(valid.status).toBe(200);
        expect(valid.setCookie.some((cookie) => cookie.startsWith("accessToken="))).toBe(true);
        expect(valid.setCookie.some((cookie) => cookie.startsWith("csrfToken="))).toBe(true);
        expect(valid.setCookie.filter((cookie) =>
            /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(cookie)
        ).length).toBeGreaterThanOrEqual(2);
    });

    it("accepts a Bearer token on a protected state-changing route without CSRF cookies", async () => {
        const adminEmail = `${tag}-bearer-admin@test.local`;
        const targetEmail = `${tag}-bearer-target@test.local`;

        const { rows: adminRows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role, status)
             VALUES ($1, $2, 'test-hash', 'admin', 'active')
             RETURNING id`,
            [`${tag} Bearer Admin`, adminEmail]
        );
        const { rows: targetRows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role, status)
             VALUES ($1, $2, 'test-hash', 'customer', 'active')
             RETURNING id`,
            [`${tag} Bearer Target`, targetEmail]
        );

        const adminId = adminRows[0].id;
        const targetId = targetRows[0].id;
        const bearerToken = jwt.sign(
            { sub: String(adminId), id: adminId, role: "admin" },
            env.JWT_SECRET,
            { algorithm: "HS256", expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"] }
        );

        try {
            const suspended = await call(
                "PATCH",
                `/admin/users/${targetId}/status`,
                { status: "suspended" },
                undefined,
                undefined,
                bearerToken
            );

            expect(suspended.status).toBe(200);
            expect(suspended.body.data).toMatchObject({
                id: targetId,
                status: "suspended",
            });
        } finally {
            await pool.query(
                "UPDATE users SET status = 'active' WHERE id = $1",
                [targetId]
            );
        }
    });

    it("rate limits repeated login attempts", async () => {
        await resetLoginLimiter();
        const email = `${tag}-ratelimit@test.local`;
        await call("POST", "/auth/register", {
            full_name: "Rate Limit User",
            email,
            password,
            role: "customer",
        });

        const statuses: number[] = [];
        for (let attempt = 0; attempt < 8; attempt++) {
            statuses.push(
                (await call("POST", "/auth/login", {
                    email,
                    password: `WrongPassword${attempt}123`,
                })).status
            );
        }

        expect(statuses).toContain(429);
    }, 15_000);
});
