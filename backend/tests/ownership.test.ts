
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.POSTGRES_DB = "aqarivo_test";

const { pool } = await import("../src/config/database");
const { env } = await import("../src/config/env");
const { authenticate } = await import("../src/middlewares/auth");
const { requirePropertyOwnership } = await import("../src/middlewares/ownership");
const { errorHandler } = await import("../src/middlewares/errorHandler");

describe("property ownership middleware", () => {
    const tag = `ownership-${Date.now()}`;
    const userIds: number[] = [];
    const propertyIds: number[] = [];

    const testApp = express();

    let server: Server;
    let base: string;

    let owner: { id: number; token: string };
    let anotherOwner: { id: number; token: string };
    let admin: { id: number; token: string };
    let propertyId: number;

    async function makeUser(role: "owner" | "admin", name: string) {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role)
             VALUES ($1, $2, 'test-hash', $3)
             RETURNING id`,
            [`${tag} ${name}`, `${tag}-${name}@test.local`, role]
        );

        const id = rows[0].id;
        userIds.push(id);

        const token = jwt.sign(
            { sub: String(id) },
            env.JWT_SECRET,
            { algorithm: "HS256" }
        );

        return { id, token };
    }

    async function makeProperty(ownerId: number) {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO properties (
                owner_id, city_id, property_type_id, title, description,
                listing_type, price, currency, area_sqm, address
            )
            SELECT
                $1,
                (SELECT id FROM cities ORDER BY id LIMIT 1),
                (SELECT id FROM property_types ORDER BY id LIMIT 1),
                $2, 'Ownership test property', 'sale',
                100000, 'USD', 100, 'Test address'
            RETURNING id`,
            [ownerId, `${tag} property`]
        );

        const id = rows[0].id;
        propertyIds.push(id);
        return id;
    }

    async function call(path: string, token?: string) {
        const response = await fetch(`${base}${path}`, {
            headers: token
                ? { Authorization: `Bearer ${token}` }
                : {},
        });

        return {
            status: response.status,
            body: await response.json() as any,
        };
    }

    // Test-only endpoint protected by the real authentication and ownership middleware.
    testApp.get(
        "/properties/:id",
        authenticate,
        requirePropertyOwnership,
        (req, res) => {
            res.status(200).json({
                success: true,
                propertyId: req.params.id,
            });
        }
    );

    testApp.use(errorHandler);

    beforeAll(async () => {
        owner = await makeUser("owner", "owner");
        anotherOwner = await makeUser("owner", "another-owner");
        admin = await makeUser("admin", "admin");

        propertyId = await makeProperty(owner.id);

        server = testApp.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });

    afterAll(async () => {
        await pool.query(
            "DELETE FROM property_price_history WHERE property_id = ANY($1)",
            [propertyIds]
        );

        await pool.query(
            "DELETE FROM properties WHERE id = ANY($1)",
            [propertyIds]
        );

        await pool.query(
            "DELETE FROM users WHERE id = ANY($1)",
            [userIds]
        );

        await new Promise<void>((resolve) => server.close(() => resolve()));

        await pool.end();
    });

    it("allows the owner to access their property", async () => {
        const result = await call(`/properties/${propertyId}`, owner.token);

        expect(result.status).toBe(200);
    });

    it("blocks another owner from accessing the property", async () => {
        const result = await call(
            `/properties/${propertyId}`,
            anotherOwner.token
        );

        expect(result.status).toBe(403);
        expect(result.body.code).toBe("FORBIDDEN");
    });

    it("allows an admin to access any property", async () => {
        const result = await call(`/properties/${propertyId}`, admin.token);

        expect(result.status).toBe(200);
    });

    it("returns 404 when the property does not exist", async () => {
        const result = await call("/properties/2000000000", owner.token);

        expect(result.status).toBe(404);
        expect(result.body.code).toBe("RESOURCE_NOT_FOUND");
    });

    it("rejects unauthenticated requests", async () => {
        const result = await call(`/properties/${propertyId}`);

        expect(result.status).toBe(401);
        expect(result.body.code).toBe("UNAUTHENTICATED");
    });

    it("rejects invalid property IDs", async () => {
        const result = await call("/properties/invalid", owner.token);

        expect(result.status).toBe(400);
        expect(result.body.code).toBe("INVALID_PROPERTY_ID");
    });
});
