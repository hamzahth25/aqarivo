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
    .query("SELECT 1 FROM amenities LIMIT 1")
    .then(() => true)
    .catch(() => false);

/** Reference data: countries, cities, property types and amenities (AQR-56). */
describe.skipIf(!dbReady)("reference data API (database)", () => {
    const tag = `rd${Date.now()}`;
    const AR = "اختبار";
    const userIds: number[] = [];
    let server: Server;
    let base: string;
    let admin: string;
    let customer: string;

    async function makeUser(role: "customer" | "admin") {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, 'not-a-real-hash', $3) RETURNING id`,
            [`${tag} ${role}`, `${tag}-${role}@test.local`, role]
        );
        userIds.push(rows[0].id);
        return jwt.sign({ sub: String(rows[0].id) }, env.JWT_SECRET, { algorithm: "HS256" });
    }

    /** Listings create price-history rows, which must go first. */
    async function removeListings(where: string, value: unknown) {
        await pool.query(`DELETE FROM property_price_history WHERE property_id IN (SELECT id FROM properties WHERE ${where})`, [value]);
        await pool.query(`DELETE FROM properties WHERE ${where}`, [value]);
    }

    async function call(method: string, path: string, token?: string, body?: unknown) {
        const response = await fetch(`${base}/api/v1${path}`, {
            method,
            headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        const text = await response.text();
        return { status: response.status, body: text ? (JSON.parse(text) as any) : null };
    }

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        admin = await makeUser("admin");
        customer = await makeUser("customer");
    });

    afterAll(async () => {
        await removeListings("title LIKE $1", `${tag}%`);
        await pool.query("DELETE FROM cities WHERE name_en LIKE $1", [`${tag}%`]);
        await pool.query("DELETE FROM countries WHERE name_en LIKE $1", [`${tag}%`]);
        await pool.query("DELETE FROM property_types WHERE name_en LIKE $1", [`${tag}%`]);
        await pool.query("DELETE FROM amenities WHERE name_en LIKE $1", [`${tag}%`]);
        await pool.query("DELETE FROM users WHERE id = ANY($1)", [userIds]);
        await new Promise((resolve) => server.close(resolve));
        await pool.end();
    });

    describe("access", () => {
        it("lets anyone read the public lists", async () => {
            for (const path of ["/countries", "/cities", "/property-types", "/amenities"]) {
                const result = await call("GET", path);
                expect(result.status).toBe(200);
                expect(result.body.data.length).toBeGreaterThan(0);
                expect(result.body.data[0]).not.toHaveProperty("usage_count");
            }
        });

        it("filters cities by country", async () => {
            const { rows } = await pool.query("SELECT id FROM countries WHERE code = 'AE'");
            const result = await call("GET", `/cities?countryId=${rows[0].id}`);
            expect(result.body.data.every((c: any) => c.country_id === rows[0].id)).toBe(true);
            expect(result.body.data.length).toBeGreaterThan(0);
        });

        it("rejects a bad country filter", async () => {
            expect((await call("GET", "/cities?countryId=abc")).status).toBe(400);
        });

        it("keeps management for admins only", async () => {
            const body = { nameEn: `${tag} x`, nameAr: AR };
            for (const path of ["/admin/countries", "/admin/cities", "/admin/property-types", "/admin/amenities"]) {
                expect((await call("POST", path, undefined, body)).status).toBe(401);
                expect((await call("POST", path, customer, body)).status).toBe(403);
                expect((await call("GET", path, customer)).status).toBe(403);
            }
            expect((await call("DELETE", "/admin/countries/1", customer)).status).toBe(403);
        });

        it("shows usage counts to admins", async () => {
            const result = await call("GET", "/admin/countries", admin);
            expect(result.status).toBe(200);
            expect(typeof result.body.data[0].usage_count).toBe("number");
        });
    });

    describe("countries and cities", () => {
        let countryId: number;
        let cityId: number;
        const country = { code: "ZQ", nameEn: `${tag} Land`, nameAr: AR, currency: "usd" };

        it("creates a country and normalises codes to upper case", async () => {
            const result = await call("POST", "/admin/countries", admin, country);
            expect(result.status).toBe(201);
            expect(result.body.data).toMatchObject({ code: "ZQ", currency: "USD", name_en: country.nameEn });
            countryId = result.body.data.id;
        });

        it("rejects a duplicate code or a name that differs only by case", async () => {
            const sameCode = await call("POST", "/admin/countries", admin, { ...country, nameEn: `${tag} Other` });
            expect(sameCode.status).toBe(409);
            expect(sameCode.body.code).toBe("DUPLICATE");
            const sameName = await call("POST", "/admin/countries", admin, { ...country, code: "ZX", nameEn: country.nameEn.toUpperCase() });
            expect(sameName.status).toBe(409);
        });

        it("validates country fields", async () => {
            const bad = [
                { ...country, code: "ZZZ" }, { ...country, currency: "US" }, { ...country, nameEn: "  " },
                { ...country, nameAr: "English only" }, { code: "ZW" },
            ];
            for (const body of bad) expect((await call("POST", "/admin/countries", admin, body)).status).toBe(400);
        });

        it("updates a country, and refuses an empty update", async () => {
            const result = await call("PATCH", `/admin/countries/${countryId}`, admin, { currency: "eur" });
            expect(result.body.data.currency).toBe("EUR");
            expect(result.body.data.code).toBe("ZQ");
            expect((await call("PATCH", `/admin/countries/${countryId}`, admin, {})).status).toBe(400);
            expect((await call("PATCH", "/admin/countries/2147483647", admin, { currency: "EUR" })).status).toBe(404);
        });

        it("does not let a country take another country's code", async () => {
            const result = await call("PATCH", `/admin/countries/${countryId}`, admin, { code: "AE" });
            expect(result.status).toBe(409);
        });

        it("creates a city, and rejects an unknown country or a duplicate name", async () => {
            const created = await call("POST", "/admin/cities", admin, { countryId, nameEn: `${tag} Town`, nameAr: AR });
            expect(created.status).toBe(201);
            cityId = created.body.data.id;
            const dup = await call("POST", "/admin/cities", admin, { countryId, nameEn: `${tag} TOWN`, nameAr: AR });
            expect(dup.status).toBe(409);
            const unknown = await call("POST", "/admin/cities", admin, { countryId: 2147483647, nameEn: `${tag} B`, nameAr: AR });
            expect(unknown.status).toBe(400);
            expect(unknown.body.code).toBe("UNKNOWN_COUNTRY");
        });

        it("allows the same city name in a different country", async () => {
            const { rows } = await pool.query("SELECT id FROM countries WHERE code = 'AE'");
            const result = await call("POST", "/admin/cities", admin, { countryId: rows[0].id, nameEn: `${tag} Town`, nameAr: AR });
            expect(result.status).toBe(201);
        });

        it("renames a city but ignores any attempt to move it", async () => {
            const result = await call("PATCH", `/admin/cities/${cityId}`, admin, { nameEn: `${tag} Town 2`, countryId: 1 });
            expect(result.status).toBe(200);
            expect(result.body.data).toMatchObject({ name_en: `${tag} Town 2`, country_id: countryId });
        });

        it("blocks deleting a country that has cities", async () => {
            const result = await call("DELETE", `/admin/countries/${countryId}`, admin);
            expect(result.status).toBe(409);
            expect(result.body.code).toBe("IN_USE");
        });

        it("blocks deleting a city that has properties", async () => {
            const owner = await pool.query<{ id: number }>("SELECT id FROM users WHERE id = ANY($1) LIMIT 1", [userIds]);
            await pool.query(
                `INSERT INTO properties (owner_id, city_id, property_type_id, title, description, listing_type, price, currency, area_sqm, address)
                 SELECT $1, $2, (SELECT min(id) FROM property_types), $3, 'Test', 'sale', 1000, 'USD', 50, 'Addr'`,
                [owner.rows[0].id, cityId, `${tag} listing`]
            );
            const result = await call("DELETE", `/admin/cities/${cityId}`, admin);
            expect(result.status).toBe(409);
            expect(result.body.code).toBe("IN_USE");
            const usage = await call("GET", `/admin/cities?countryId=${countryId}`, admin);
            expect(usage.body.data.find((c: any) => c.id === cityId).usage_count).toBe(1);
        });

        it("deletes unused records", async () => {
            await removeListings("title LIKE $1", `${tag}%`);
            expect((await call("DELETE", `/admin/cities/${cityId}`, admin)).status).toBe(204);
            expect((await call("DELETE", `/admin/cities/${cityId}`, admin)).status).toBe(404);
            await pool.query("DELETE FROM cities WHERE country_id = $1", [countryId]);
            expect((await call("DELETE", `/admin/countries/${countryId}`, admin)).status).toBe(204);
        });
    });

    describe.each([
        ["property-types", "property_types"],
        ["amenities", "amenities"],
    ])("%s", (path, table) => {
        let id: number;

        it("builds a slug from the English name when none is sent", async () => {
            const result = await call("POST", `/admin/${path}`, admin, { nameEn: `${tag} Rooftop Pool!`, nameAr: AR });
            expect(result.status).toBe(201);
            expect(result.body.data.slug).toBe(`${tag}-rooftop-pool`);
            id = result.body.data.id;
        });

        it("rejects a duplicate slug or a name that differs only by case", async () => {
            const sameSlug = await call("POST", `/admin/${path}`, admin, { nameEn: `${tag} Different`, nameAr: AR, slug: `${tag}-rooftop-pool` });
            expect(sameSlug.status).toBe(409);
            const sameName = await call("POST", `/admin/${path}`, admin, { nameEn: `${tag} ROOFTOP POOL!`, nameAr: AR });
            expect(sameName.status).toBe(409);
        });

        it("validates the slug and names", async () => {
            for (const body of [{ nameEn: `${tag} a`, nameAr: AR, slug: "Bad Slug" }, { nameEn: `${tag} a`, nameAr: "English" }, { nameEn: "", nameAr: AR }]) {
                expect((await call("POST", `/admin/${path}`, admin, body)).status).toBe(400);
            }
        });

        it("updates, and returns 404 for an unknown id", async () => {
            const result = await call("PATCH", `/admin/${path}/${id}`, admin, { nameAr: "اسم جديد" });
            expect(result.body.data.name_ar).toBe("اسم جديد");
            expect((await call("PATCH", `/admin/${path}/2147483647`, admin, { nameAr: AR })).status).toBe(404);
        });

        it("blocks deleting a record that properties use, then deletes an unused one", async () => {
            const owner = await pool.query<{ id: number }>("SELECT id FROM users WHERE id = ANY($1) LIMIT 1", [userIds]);
            const property = await pool.query<{ id: number }>(
                `INSERT INTO properties (owner_id, city_id, property_type_id, title, description, listing_type, price, currency, area_sqm, address)
                 SELECT $1, (SELECT min(id) FROM cities), ${table === "property_types" ? "$3" : "(SELECT min(id) FROM property_types)"},
                        $2, 'Test', 'sale', 1000, 'USD', 50, 'Addr' RETURNING id`,
                table === "property_types" ? [owner.rows[0].id, `${tag} listing`, id] : [owner.rows[0].id, `${tag} listing`]
            );
            if (table === "amenities") await pool.query("INSERT INTO property_amenities VALUES ($1, $2)", [property.rows[0].id, id]);

            const blocked = await call("DELETE", `/admin/${path}/${id}`, admin);
            expect(blocked.status).toBe(409);
            expect(blocked.body.code).toBe("IN_USE");
            const list = await call("GET", `/admin/${path}`, admin);
            expect(list.body.data.find((r: any) => r.id === id).usage_count).toBe(1);

            await removeListings("id = $1", property.rows[0].id);
            expect((await call("DELETE", `/admin/${path}/${id}`, admin)).status).toBe(204);
        });
    });
});
