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
    .query("SELECT 1 FROM reports LIMIT 1")
    .then(() => true)
    .catch(() => false);

describe.skipIf(!dbReady)("property reports API (database)", () => {
    const tag = `rp-${Date.now()}`;
    const userIds: number[] = [];
    const propertyIds: number[] = [];
    let server: Server;
    let base: string;
    let admin: { id: number; token: string };
    let owner: { id: number; token: string };

    async function makeUser(role: "customer" | "owner" | "admin", name: string) {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role)
             VALUES ($1, $2, 'not-a-real-hash', $3) RETURNING id`,
            [`${tag} ${name}`, `${tag}-${name}@test.local`, role]
        );
        const id = rows[0].id;
        userIds.push(id);
        return { id, token: jwt.sign({ sub: String(id) }, env.JWT_SECRET, { algorithm: "HS256" }) };
    }

    async function makeProperty(ownerId: number, approved = true) {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO properties (owner_id, city_id, property_type_id, title, description, listing_type,
                    price, currency, area_sqm, address, status, reviewed_by, reviewed_at)
             SELECT $1, (SELECT min(id) FROM cities), (SELECT min(id) FROM property_types), $2, 'Test', 'sale',
                    100000, 'USD', 100, 'Test address', $3::varchar, $4::int,
                    CASE WHEN $4::int IS NULL THEN NULL ELSE now() END
             RETURNING id`,
            [ownerId, `${tag} listing`, approved ? "approved" : "pending", approved ? admin.id : null]
        );
        propertyIds.push(rows[0].id);
        return rows[0].id;
    }

    async function call(method: string, path: string, token?: string, body?: unknown) {
        const response = await fetch(`${base}/api/v1${path}`, {
            method,
            headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(body ? { "Content-Type": "application/json" } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
        });
        return { status: response.status, body: (await response.json()) as any };
    }

    const report = (token: string | undefined, propertyId: number) =>
        call("POST", "/reports", token, { propertyId, reason: "Wrong price", details: "Too cheap to be real" });

    /** A fresh customer with one open report on a fresh approved listing. */
    async function openReport(name: string) {
        const customer = await makeUser("customer", name);
        const propertyId = await makeProperty(owner.id);
        const created = await report(customer.token, propertyId);
        return { customer, propertyId, reportId: created.body.data.id as number };
    }

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        admin = await makeUser("admin", "admin");
        owner = await makeUser("owner", "owner");
    });

    afterAll(async () => {
        await pool.query("DELETE FROM reports WHERE property_id = ANY($1)", [propertyIds]);
        await pool.query("DELETE FROM property_price_history WHERE property_id = ANY($1)", [propertyIds]);
        await pool.query("DELETE FROM properties WHERE id = ANY($1)", [propertyIds]);
        await pool.query("DELETE FROM users WHERE id = ANY($1)", [userIds]);
        await new Promise((resolve) => server.close(resolve));
        await pool.end();
    });

    describe("submitting a report", () => {
        it("saves the reason and returns nothing about the owner", async () => {
            const customer = await makeUser("customer", "submit");
            const propertyId = await makeProperty(owner.id);

            const result = await report(customer.token, propertyId);

            expect(result.status).toBe(201);
            expect(result.body.data).toMatchObject({ property_id: propertyId, reason: "Wrong price", status: "pending" });
            expect(JSON.stringify(result.body)).not.toMatch(/owner|email/);
        });

        it("requires a signed-in user", async () => {
            expect((await report(undefined, await makeProperty(owner.id))).status).toBe(401);
        });

        it("allows only one open report per user and listing, even when sent twice at once", async () => {
            const customer = await makeUser("customer", "twice");
            const propertyId = await makeProperty(owner.id);

            const results = await Promise.all([report(customer.token, propertyId), report(customer.token, propertyId)]);

            expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
        });

        it("allows a new report after the earlier one is closed", async () => {
            const { customer, propertyId, reportId } = await openReport("again");
            await call("PATCH", `/admin/reports/${reportId}`, admin.token, { status: "dismissed", note: "Checked" });

            expect((await report(customer.token, propertyId)).status).toBe(201);
        });

        it("hides listings that are not public, and suspended owners' listings", async () => {
            const customer = await makeUser("customer", "hidden");
            expect((await report(customer.token, await makeProperty(owner.id, false))).status).toBe(404);
            expect((await report(customer.token, 2_000_000_000)).status).toBe(404);

            const suspended = await makeUser("owner", "suspended-owner");
            const propertyId = await makeProperty(suspended.id);
            await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [suspended.id]);
            expect((await report(customer.token, propertyId)).status).toBe(404);
        });

        it("refuses your own listing and invalid input", async () => {
            const propertyId = await makeProperty(owner.id);

            expect((await report(owner.token, propertyId)).body.code).toBe("OWN_LISTING");
            const bad = await call("POST", "/reports", owner.token, { propertyId, reason: "Because" });
            expect(bad.status).toBe(400);
        });
    });

    describe("admin queue", () => {
        it("is admin only", async () => {
            const { customer, reportId } = await openReport("nosy");

            for (const user of [customer, owner]) {
                expect((await call("GET", "/admin/reports", user.token)).status).toBe(403);
                expect((await call("PATCH", `/admin/reports/${reportId}`, user.token, { status: "resolved", note: "x" })).status).toBe(403);
            }
        });

        it("lists reports with the listing and the reporter", async () => {
            const { reportId, propertyId } = await openReport("listed");

            const result = await call("GET", "/admin/reports?status=pending&limit=100", admin.token);
            const found = result.body.data.find((r: any) => r.id === reportId);

            expect(result.status).toBe(200);
            expect(found.property_id).toBe(propertyId);
            expect(found.reporter_email).toContain(tag);
        });

        it("moves a report to reviewing and then resolves it with a saved note", async () => {
            const { reportId } = await openReport("resolve");

            expect((await call("PATCH", `/admin/reports/${reportId}`, admin.token, { status: "reviewing" })).status).toBe(200);
            const resolved = await call("PATCH", `/admin/reports/${reportId}`, admin.token, {
                status: "resolved",
                note: "Listing corrected",
            });

            expect(resolved.status).toBe(200);
            const { rows } = await pool.query("SELECT status, resolution_note, reviewed_by, reviewed_at FROM reports WHERE id = $1", [reportId]);
            expect(rows[0]).toMatchObject({ status: "resolved", resolution_note: "Listing corrected", reviewed_by: admin.id });
            expect(rows[0].reviewed_at).not.toBeNull();
        });

        it("requires a note to close and never reopens a closed report", async () => {
            const { reportId } = await openReport("closed");

            expect((await call("PATCH", `/admin/reports/${reportId}`, admin.token, { status: "dismissed" })).body.code).toBe("NOTE_REQUIRED");
            await call("PATCH", `/admin/reports/${reportId}`, admin.token, { status: "dismissed", note: "Not a problem" });

            expect((await call("PATCH", `/admin/reports/${reportId}`, admin.token, { status: "resolved", note: "x" })).status).toBe(409);
            expect((await call("PATCH", "/admin/reports/2000000000", admin.token, { status: "resolved", note: "x" })).status).toBe(404);
        });
    });
});
