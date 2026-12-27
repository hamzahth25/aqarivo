import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.POSTGRES_DB = "aqarivo_test";

const { pool } = await import("../src/config/database");
const { default: app } = await import("../src/app");

const dbReady = await pool
    .query("SELECT 1 FROM users LIMIT 1")
    .then(() => true)
    .catch(() => false);

describe.skipIf(!dbReady)("profile API (database)", () => {
    const tag = `profile-${Date.now()}`;
    const password = "ProfilePassword123!";
    const email = `${tag}@test.local`;
    let server: Server;
    let base: string;
    let userId: number;
    let cookies: Record<string, string>;
    let csrfToken: string;
    const uploadedFiles: string[] = [];

    function parseCookies(response: Response): Record<string, string> {
        const headers = response.headers as Headers & { getSetCookie?: () => string[] };
        const setCookies = headers.getSetCookie?.()
            ?? (response.headers.get("set-cookie") ? [response.headers.get("set-cookie")!] : []);
        const result: Record<string, string> = {};
        for (const setCookie of setCookies) {
            const pair = setCookie.split(";")[0];
            const index = pair.indexOf("=");
            if (index >= 0) result[pair.slice(0, index)] = pair.slice(index + 1);
        }
        return result;
    }

    async function call(
        method: string,
        route: string,
        body?: unknown,
        options?: { form?: FormData; withCsrf?: boolean }
    ) {
        const headers: Record<string, string> = {};
        if (cookies) headers.Cookie = Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ");
        if (options?.withCsrf) headers["X-CSRF-Token"] = csrfToken;
        if (body && !options?.form) headers["Content-Type"] = "application/json";

        const response = await fetch(`${base}/api/v1${route}`, {
            method,
            headers,
            body: options?.form ?? (body ? JSON.stringify(body) : undefined),
        });
        const responseCookies = parseCookies(response);
        for (const [name, value] of Object.entries(responseCookies)) cookies[name] = value;
        return {
            status: response.status,
            body: await response.json() as any,
        };
    }

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

        const registered = await call("POST", "/auth/register", {
            full_name: "Profile Test User",
            email,
            password,
            role: "customer",
        });
        expect(registered.status).toBe(201);

        const found = await pool.query<{ id: number }>(
            "SELECT id FROM users WHERE email = $1",
            [email]
        );
        userId = found.rows[0].id;

        const loginResponse = await fetch(`${base}/api/v1/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
        });
        cookies = parseCookies(loginResponse);
        csrfToken = cookies.csrfToken;
        expect(loginResponse.status).toBe(200);
    });

    afterAll(async () => {
        for (const avatarUrl of uploadedFiles) {
            await unlink(path.resolve(process.cwd(), `.${avatarUrl}`)).catch(() => undefined);
        }
        await pool.query("DELETE FROM users WHERE email LIKE $1", [`${tag}%`]);
        await new Promise<void>((resolve) => server.close(() => resolve()));
        await pool.end();
    });

    it("updates safe profile fields and normalizes email", async () => {
        const updatedEmail = `${tag}-updated@test.local`;
        const result = await call("PATCH", "/profile", {
            full_name: "Updated Profile User",
            email: `  ${updatedEmail.toUpperCase()}  `,
            phone: "+970599000000",
            business_name: "",
        }, { withCsrf: true });

        expect(result.status).toBe(200);
        expect(result.body.data).toMatchObject({
            id: userId,
            full_name: "Updated Profile User",
            email: updatedEmail,
            phone: "+970599000000",
            business_name: null,
        });
        expect(JSON.stringify(result.body)).not.toContain("password_hash");
    });

    it("rejects a duplicate email with 409", async () => {
        await pool.query(
            `INSERT INTO users (full_name, email, password_hash, role)
             VALUES ($1, $2, 'test-hash', 'owner')`,
            [`${tag} Duplicate`, `${tag}-duplicate@test.local`]
        );

        const result = await call("PATCH", "/profile", {
            email: `${tag}-duplicate@test.local`,
        }, { withCsrf: true });

        expect(result.status).toBe(409);
        expect(result.body.code).toBe("EMAIL_ALREADY_EXISTS");
    });

    it("rejects an invalid avatar signature", async () => {
        const form = new FormData();
        form.append("avatar", new Blob(["not-an-image"], { type: "image/png" }), "avatar.png");

        const result = await call("POST", "/profile/avatar", undefined, {
            form,
            withCsrf: true,
        });

        expect(result.status).toBe(400);
        expect(result.body.code).toBe("INVALID_AVATAR_TYPE");
    });

    it("accepts a valid PNG signature and stores a random avatar filename", async () => {
        const png = Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
            "base64"
        );
        const form = new FormData();
        form.append("avatar", new Blob([png], { type: "image/png" }), "avatar.png");

        const result = await call("POST", "/profile/avatar", undefined, {
            form,
            withCsrf: true,
        });

        expect(result.status).toBe(200);
        expect(result.body.data.avatar_url).toMatch(/^\/uploads\/avatars\/[a-f0-9]{32}\.png$/);
        uploadedFiles.push(result.body.data.avatar_url);

        const avatarResponse = await fetch(`${base}${result.body.data.avatar_url}`);
        expect(avatarResponse.status).toBe(200);
        expect(avatarResponse.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
    });

    it("changes password only with the correct current password", async () => {
        const wrong = await call("PATCH", "/profile/password", {
            current_password: "WrongPassword123!",
            new_password: "NewProfilePassword123!",
            confirm_password: "NewProfilePassword123!",
        }, { withCsrf: true });
        expect(wrong.status).toBe(401);
        expect(wrong.body.code).toBe("INVALID_CURRENT_PASSWORD");

        const correct = await call("PATCH", "/profile/password", {
            current_password: password,
            new_password: "NewProfilePassword123!",
            confirm_password: "NewProfilePassword123!",
        }, { withCsrf: true });
        expect(correct.status).toBe(200);
    }, 15_000);
});
