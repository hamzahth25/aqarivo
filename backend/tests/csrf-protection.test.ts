import cookieParser from "cookie-parser";
import express from "express";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { env } from "../src/config/env";
import { csrfProtection } from "../src/middlewares/csrf-protection";
import { generateCsrfToken } from "../src/utils/csrf";

const accessToken = "test-access-token";
const csrfToken = generateCsrfToken(accessToken);

const app = express();
app.use(cookieParser());
app.post("/logout", csrfProtection, (_req, res) => {
    res.sendStatus(204);
});

describe("csrfProtection", () => {
    // The diagnostics field is only sent in development
    beforeAll(() => {
        env.NODE_ENV = "development";
    });

    it("reports both cookies and the header missing when none are sent", async () => {
        const response = await request(app).post("/logout");

        expect(response.status).toBe(403);
        expect(response.body).toMatchObject({
            code: "CSRF_TOKEN_MISSING",
            diagnostics: {
                accessTokenCookieMissing: true,
                csrfTokenCookieMissing: true,
                csrfHeaderMissing: true,
            },
        });
    });

    it("reports a missing CSRF header when both cookies are sent", async () => {
        const response = await request(app)
            .post("/logout")
            .set("Cookie", `accessToken=${accessToken}; csrfToken=${csrfToken}`);

        expect(response.status).toBe(403);
        expect(response.body).toMatchObject({
            code: "CSRF_TOKEN_MISSING",
            diagnostics: {
                accessTokenCookieMissing: false,
                csrfTokenCookieMissing: false,
                csrfHeaderMissing: true,
            },
        });
    });

    it("reports a missing CSRF cookie when the access cookie and header are sent", async () => {
        const response = await request(app)
            .post("/logout")
            .set("Cookie", `accessToken=${accessToken}`)
            .set("X-CSRF-Token", csrfToken);

        expect(response.status).toBe(403);
        expect(response.body).toMatchObject({
            code: "CSRF_TOKEN_MISSING",
            diagnostics: {
                accessTokenCookieMissing: false,
                csrfTokenCookieMissing: true,
                csrfHeaderMissing: false,
            },
        });
    });

    it("rejects a header that does not match the CSRF cookie", async () => {
        const response = await request(app)
            .post("/logout")
            .set("Cookie", `accessToken=${accessToken}; csrfToken=${csrfToken}`)
            .set("X-CSRF-Token", "different-token");

        expect(response.status).toBe(403);
        expect(response.body.code).toBe("CSRF_TOKEN_MISMATCH");
    });

    it("does not send diagnostics outside development", async () => {
        env.NODE_ENV = "production";
        const response = await request(app).post("/logout");
        env.NODE_ENV = "development";

        expect(response.status).toBe(403);
        expect(response.body.diagnostics).toBeUndefined();
    });

    it("accepts a valid CSRF cookie, header, and access cookie", async () => {
        const response = await request(app)
            .post("/logout")
            .set("Cookie", `accessToken=${accessToken}; csrfToken=${csrfToken}`)
            .set("X-CSRF-Token", csrfToken);

        expect(response.status).toBe(204);
    });
});
