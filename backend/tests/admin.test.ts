import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { ModerationState, PropertyStatus } from "../src/services/admin-service";

// Pin the test database BEFORE anything that opens a connection is loaded, so these tests
// can never touch the dev database. Create it once: CREATE DATABASE aqarivo_test; then run
// the migration and seed on it. Without it, the database tests below are skipped.
process.env.POSTGRES_DB = "aqarivo_test";

const { AppError } = await import("../src/utils/apiResponse");
const { planModeration } = await import("../src/services/admin-service");

const ADMIN = 7;
const NOW = new Date("2026-01-01T00:00:00Z");

function listing(
    status: PropertyStatus,
    overrides: Partial<ModerationState> = {}
): ModerationState {
    return {
        status,
        reviewed_by: null,
        reviewed_at: null,
        review_note: null,
        verified_by: null,
        verified_at: null,
        featured_until: null,
        ...overrides,
    };
}

function errorCode(fn: () => unknown): string | undefined {
    try {
        fn();
    } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        return (error as AppError).code;
    }
    throw new Error("expected the call to throw");
}

describe("approve", () => {
    it("publishes a pending listing and records who reviewed it", () => {
        const next = planModeration(listing("pending"), "approve", ADMIN, "Looks good", NOW);

        expect(next.status).toBe("approved");
        expect(next.reviewed_by).toBe(ADMIN);
        expect(next.reviewed_at).toEqual(NOW);
        expect(next.review_note).toBe("Looks good");
    });

    it("works without a note", () => {
        expect(planModeration(listing("pending"), "approve", ADMIN, null, NOW).review_note).toBeNull();
    });

    it.each(["draft", "approved", "rejected", "archived"] as const)(
        "refuses a %s listing",
        (status) => {
            expect(errorCode(() => planModeration(listing(status), "approve", ADMIN, null))).toBe(
                "INVALID_TRANSITION"
            );
        }
    );
});

describe("reject", () => {
    it("rejects a pending listing with a reason", () => {
        const next = planModeration(listing("pending"), "reject", ADMIN, "  Blurry photos ", NOW);

        expect(next.status).toBe("rejected");
        expect(next.review_note).toBe("Blurry photos");
        expect(next.reviewed_by).toBe(ADMIN);
    });

    it.each([null, "", "   "])("requires a reason (got %j)", (note) => {
        expect(errorCode(() => planModeration(listing("pending"), "reject", ADMIN, note))).toBe(
            "NOTE_REQUIRED"
        );
    });

    it("only applies to pending listings", () => {
        expect(errorCode(() => planModeration(listing("approved"), "reject", ADMIN, "x"))).toBe(
            "INVALID_TRANSITION"
        );
    });
});

describe("verify / unverify", () => {
    it("verifies an approved listing", () => {
        const next = planModeration(listing("approved"), "verify", ADMIN, null, NOW);

        expect(next.verified_by).toBe(ADMIN);
        expect(next.verified_at).toEqual(NOW);
        expect(next.status).toBe("approved");
    });

    it.each(["draft", "pending", "rejected", "archived"] as const)(
        "refuses to verify a %s listing",
        (status) => {
            expect(errorCode(() => planModeration(listing(status), "verify", ADMIN, null))).toBe(
                "INVALID_TRANSITION"
            );
        }
    );

    it("refuses to verify twice", () => {
        const verified = listing("approved", { verified_by: 1, verified_at: NOW });
        expect(errorCode(() => planModeration(verified, "verify", ADMIN, null))).toBe(
            "ALREADY_VERIFIED"
        );
    });

    it("removes the badge and keeps the listing published", () => {
        const verified = listing("approved", { verified_by: 1, verified_at: NOW });
        const next = planModeration(verified, "unverify", ADMIN, null);

        expect(next.verified_by).toBeNull();
        expect(next.verified_at).toBeNull();
        expect(next.status).toBe("approved");
    });

    it("refuses to unverify a listing that has no badge", () => {
        expect(errorCode(() => planModeration(listing("approved"), "unverify", ADMIN, null))).toBe(
            "NOT_VERIFIED"
        );
    });
});

describe("archive", () => {
    it("removes the badge and the promotion so an archived listing cannot stay featured", () => {
        const live = listing("approved", {
            reviewed_by: 1,
            reviewed_at: NOW,
            verified_by: 1,
            verified_at: NOW,
            featured_until: new Date("2027-01-01T00:00:00Z"),
        });
        const next = planModeration(live, "archive", ADMIN, "Sold elsewhere", NOW);

        expect(next.status).toBe("archived");
        expect(next.verified_at).toBeNull();
        expect(next.verified_by).toBeNull();
        expect(next.featured_until).toBeNull();
        expect(next.review_note).toBe("Sold elsewhere");
    });

    it("requires a reason", () => {
        expect(errorCode(() => planModeration(listing("approved"), "archive", ADMIN, null))).toBe(
            "NOTE_REQUIRED"
        );
    });

    it("cannot archive twice", () => {
        expect(errorCode(() => planModeration(listing("archived"), "archive", ADMIN, "x"))).toBe(
            "INVALID_TRANSITION"
        );
    });
});

it("never mutates the state it was given", () => {
    const before = listing("pending");
    const snapshot = { ...before };

    planModeration(before, "approve", ADMIN, "ok", NOW);

    expect(before).toEqual(snapshot);
});

it("always satisfies the database rule: approved or rejected needs a reviewer", () => {
    for (const action of ["approve", "reject"] as const) {
        const next = planModeration(listing("pending"), action, ADMIN, "reason", NOW);
        expect(next.reviewed_by).not.toBeNull();
        expect(next.reviewed_at).not.toBeNull();
    }
});

// ─────────────────────────────────────────────────────────────────────────────
// Integration tests: real Express app + real PostgreSQL (the aqarivo_test database).
// Skipped automatically when that database has not been created and migrated.
// ─────────────────────────────────────────────────────────────────────────────

const { pool } = await import("../src/config/database");
const { env } = await import("../src/config/env");
const { default: app } = await import("../src/app");

const dbReady = await pool
    .query("SELECT 1 FROM users LIMIT 1")
    .then(() => true)
    .catch(() => false);

describe.skipIf(!dbReady)("admin API (database)", () => {
    const tag = `it-${Date.now()}`;
    const userIds: number[] = [];
    const propertyIds: number[] = [];
    let server: Server;
    let base: string;
    let admin: { id: number; token: string };
    let owner: { id: number; token: string };
    let customer: { id: number; token: string };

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

    async function makeProperty(ownerId: number, status = "pending") {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO properties (owner_id, city_id, property_type_id, title, description,
                    listing_type, price, currency, area_sqm, address, status)
             SELECT $1, (SELECT id FROM cities ORDER BY id LIMIT 1),
                    (SELECT id FROM property_types ORDER BY id LIMIT 1),
                    $2, 'Test description', 'sale', 100000, 'USD', 100, 'Test address', $3
             RETURNING id`,
            [ownerId, `${tag} listing`, status]
        );
        propertyIds.push(rows[0].id);
        return rows[0].id;
    }

    async function call(method: string, path: string, token?: string, body?: unknown) {
        const response = await fetch(`${base}/api/v1/admin${path}`, {
            method,
            headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(body ? { "Content-Type": "application/json" } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
        });
        return { status: response.status, body: (await response.json()) as any };
    }

    const dbRow = async (sql: string, params: unknown[]) => (await pool.query(sql, params)).rows[0];

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        admin = await makeUser("admin", "admin");
        owner = await makeUser("owner", "owner");
        customer = await makeUser("customer", "customer");
    });

    afterAll(async () => {
        await pool.query("DELETE FROM notifications WHERE user_id = ANY($1)", [userIds]);
        await pool.query("DELETE FROM property_price_history WHERE property_id = ANY($1)", [propertyIds]);
        await pool.query("DELETE FROM properties WHERE id = ANY($1)", [propertyIds]);
        await pool.query("DELETE FROM users WHERE id = ANY($1)", [userIds]);
        await new Promise((resolve) => server.close(resolve));
        await pool.end();
    });

    describe("access control", () => {
        it("rejects a request with no token", async () => {
            expect((await call("GET", "/users")).status).toBe(401);
        });

        it("rejects a garbage token", async () => {
            expect((await call("GET", "/users", "not.a.jwt")).status).toBe(401);
        });

        it("rejects a token signed with the wrong secret", async () => {
            const forged = jwt.sign({ sub: String(admin.id) }, "x".repeat(40), { algorithm: "HS256" });
            expect((await call("GET", "/users", forged)).status).toBe(401);
        });

        it("blocks a customer and an owner from every admin action", async () => {
            const id = await makeProperty(owner.id);

            for (const user of [customer, owner]) {
                expect((await call("GET", "/users", user.token)).status).toBe(403);
                expect((await call("GET", "/properties", user.token)).status).toBe(403);
                expect((await call("PATCH", `/users/${customer.id}/status`, user.token, { status: "suspended" })).status).toBe(403);
                expect((await call("PATCH", `/properties/${id}/moderation`, user.token, { action: "approve" })).status).toBe(403);
            }

            // ...and nothing changed.
            expect((await dbRow("SELECT status FROM properties WHERE id = $1", [id])).status).toBe("pending");
            expect((await dbRow("SELECT status FROM users WHERE id = $1", [customer.id])).status).toBe("active");
        });

        it("blocks a suspended admin even with a valid token", async () => {
            const suspendedAdmin = await makeUser("admin", "suspended-admin");
            await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [suspendedAdmin.id]);

            const result = await call("GET", "/users", suspendedAdmin.token);

            expect(result.status).toBe(403);
            expect(result.body.code).toBe("ACCOUNT_SUSPENDED");
        });
    });

    describe("user management", () => {
        it("lists users without exposing password hashes", async () => {
            const result = await call("GET", `/users?q=${tag}&limit=2`, admin.token);

            expect(result.status).toBe(200);
            expect(result.body.data.length).toBeLessThanOrEqual(2);
            expect(result.body.meta.total).toBeGreaterThanOrEqual(3);
            expect(JSON.stringify(result.body)).not.toContain("password");
        });

        it("filters by role and treats % in a search literally", async () => {
            const byRole = await call("GET", `/users?q=${tag}&role=owner`, admin.token);
            expect(byRole.body.data.every((u: any) => u.role === "owner")).toBe(true);

            const wildcard = await call("GET", "/users?q=%25", admin.token);
            expect(wildcard.body.meta.total).toBe(0);
        });

        it("suspends and reactivates a user", async () => {
            const target = await makeUser("owner", "target");

            const suspended = await call("PATCH", `/users/${target.id}/status`, admin.token, { status: "suspended" });
            expect(suspended.status).toBe(200);
            expect(suspended.body.data.status).toBe("suspended");
            expect((await dbRow("SELECT status FROM users WHERE id = $1", [target.id])).status).toBe("suspended");

            // Suspension is enforced immediately: the target's own token stops working.
            const blocked = await fetch(`${base}/api/v1/admin/users`, {
                headers: { Authorization: `Bearer ${target.token}` },
            });
            expect(((await blocked.json()) as any).code).toBe("ACCOUNT_SUSPENDED");

            expect((await call("PATCH", `/users/${target.id}/status`, admin.token, { status: "suspended" })).status).toBe(409);
            expect((await call("PATCH", `/users/${target.id}/status`, admin.token, { status: "active" })).body.data.status).toBe("active");
        });

        it("refuses to suspend yourself, another admin, or a missing user", async () => {
            const otherAdmin = await makeUser("admin", "other-admin");

            expect((await call("PATCH", `/users/${admin.id}/status`, admin.token, { status: "suspended" })).status).toBe(400);
            expect((await call("PATCH", `/users/${otherAdmin.id}/status`, admin.token, { status: "suspended" })).status).toBe(403);
            expect((await call("PATCH", "/users/2000000000/status", admin.token, { status: "suspended" })).status).toBe(404);
        });

        it("validates input", async () => {
            expect((await call("PATCH", `/users/${customer.id}/status`, admin.token, { status: "banned" })).status).toBe(400);
            expect((await call("PATCH", "/users/abc/status", admin.token, { status: "active" })).status).toBe(400);
            expect((await call("PATCH", "/users/99999999999/status", admin.token, { status: "active" })).status).toBe(400);
            expect((await call("GET", "/users?limit=1000", admin.token)).status).toBe(400);
        });
    });

    describe("property moderation", () => {
        it("lists pending listings by default and shows one in detail", async () => {
            const id = await makeProperty(owner.id);

            const list = await call("GET", `/properties?q=${tag}`, admin.token);
            expect(list.status).toBe(200);
            expect(list.body.data.map((p: any) => p.id)).toContain(id);
            expect(list.body.data.every((p: any) => p.status === "pending")).toBe(true);

            const detail = await call("GET", `/properties/${id}`, admin.token);
            expect(detail.body.data.owner_email).toContain(tag);
            expect(detail.body.data.images).toEqual([]);
            expect((await call("GET", "/properties/2000000000", admin.token)).status).toBe(404);
        });

        it("approves a pending listing, saves the review and notifies the owner", async () => {
            const id = await makeProperty(owner.id);

            const result = await call("PATCH", `/properties/${id}/moderation`, admin.token, {
                action: "approve",
                note: "Photos verified",
            });

            expect(result.status).toBe(200);
            const row = await dbRow(
                "SELECT status, reviewed_by, reviewed_at, review_note FROM properties WHERE id = $1",
                [id]
            );
            expect(row.status).toBe("approved");
            expect(row.reviewed_by).toBe(admin.id);
            expect(row.reviewed_at).not.toBeNull();
            expect(row.review_note).toBe("Photos verified");

            const note = await dbRow(
                "SELECT type, payload FROM notifications WHERE user_id = $1 AND payload->>'propertyId' = $2",
                [owner.id, String(id)]
            );
            expect(note.type).toBe("property_review");
            expect(note.payload.action).toBe("approve");

            // Approved listings now match the public rule used by the marketplace queries.
            const publicRow = await dbRow(
                "SELECT count(*)::int AS n FROM properties WHERE id = $1 AND status = 'approved' AND availability = 'available'",
                [id]
            );
            expect(publicRow.n).toBe(1);
        });

        it("keeps unapproved listings out of the public rule", async () => {
            const id = await makeProperty(owner.id);
            await call("PATCH", `/properties/${id}/moderation`, admin.token, { action: "reject", note: "Blurry photos" });

            const publicRow = await dbRow(
                "SELECT count(*)::int AS n FROM properties WHERE id = $1 AND status = 'approved'",
                [id]
            );
            expect(publicRow.n).toBe(0);
            expect((await dbRow("SELECT review_note FROM properties WHERE id = $1", [id])).review_note).toBe("Blurry photos");
        });

        it("requires a note to reject and refuses invalid transitions", async () => {
            const id = await makeProperty(owner.id);

            expect((await call("PATCH", `/properties/${id}/moderation`, admin.token, { action: "reject" })).body.code).toBe("NOTE_REQUIRED");
            expect((await call("PATCH", `/properties/${id}/moderation`, admin.token, { action: "verify" })).status).toBe(409);

            await call("PATCH", `/properties/${id}/moderation`, admin.token, { action: "approve" });
            expect((await call("PATCH", `/properties/${id}/moderation`, admin.token, { action: "approve" })).status).toBe(409);
        });

        it("verifies an approved listing, and archiving removes the badge and the promotion", async () => {
            const id = await makeProperty(owner.id);
            await call("PATCH", `/properties/${id}/moderation`, admin.token, { action: "approve" });
            await call("PATCH", `/properties/${id}/moderation`, admin.token, { action: "verify" });

            let row = await dbRow("SELECT verified_by, verified_at FROM properties WHERE id = $1", [id]);
            expect(row.verified_by).toBe(admin.id);
            expect(row.verified_at).not.toBeNull();

            await pool.query("UPDATE properties SET featured_until = now() + interval '7 days' WHERE id = $1", [id]);
            const archived = await call("PATCH", `/properties/${id}/moderation`, admin.token, {
                action: "archive",
                note: "Removed by request",
            });

            expect(archived.status).toBe(200);
            row = await dbRow("SELECT status, verified_at, featured_until FROM properties WHERE id = $1", [id]);
            expect(row.status).toBe("archived");
            expect(row.verified_at).toBeNull();
            expect(row.featured_until).toBeNull();
        });

        it("validates the request and the listing id", async () => {
            const id = await makeProperty(owner.id);

            expect((await call("PATCH", `/properties/${id}/moderation`, admin.token, { action: "delete" })).status).toBe(400);
            expect((await call("PATCH", `/properties/${id}/moderation`, admin.token, {})).status).toBe(400);
            expect((await call("PATCH", "/properties/2000000000/moderation", admin.token, { action: "approve" })).status).toBe(404);
            expect((await call("GET", "/properties?status=weird", admin.token)).status).toBe(400);
        });

        it("lets only one of two simultaneous approvals win", async () => {
            const id = await makeProperty(owner.id);

            const results = await Promise.all([
                call("PATCH", `/properties/${id}/moderation`, admin.token, { action: "approve" }),
                call("PATCH", `/properties/${id}/moderation`, admin.token, { action: "approve" }),
            ]);

            expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
            const notes = await dbRow(
                "SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND payload->>'propertyId' = $2",
                [owner.id, String(id)]
            );
            expect(notes.n).toBe(1);
        });
    });
});
