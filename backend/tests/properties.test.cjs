const { before, after, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const { readdirSync, rmSync } = require("node:fs");
const { join } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const sharp = require("sharp");

const { signIn, startTestServer } = require("./testServer.cjs");

let testServer, pool, owner, otherOwner, customer, guest, adminId, listing;

const image = (width, height) => sharp({
    create: { width, height, channels: 3, background: "#abc" }
}).png().toBuffer();

// Sign in with real access and CSRF cookies and return a small API client
async function createClient(role) {
    const headers = {};
    let user, csrfToken;

    if (role) {
        const { rows } = await pool.query(
            `INSERT INTO users (full_name, email, password_hash, role)
             VALUES ($1, gen_random_uuid() || '@example.test', 'unused', $1) RETURNING *`, [role]
        );
        user = rows[0];
        ({ cookie: headers.cookie, csrfToken } = signIn(user));
    }

    async function send(method, path, body) {
        const requestHeaders = { ...headers };

        // Guests have no CSRF token, so protected changes refuse them
        if (method !== "GET" && csrfToken) requestHeaders["X-CSRF-Token"] = csrfToken;
        if (body && !(body instanceof FormData)) {
            requestHeaders["Content-Type"] = "application/json";
            body = JSON.stringify(body);
        }

        const response = await fetch(testServer.url + path, { method, headers: requestHeaders, body });
        const isJson = response.headers.get("content-type")?.includes("json");
        const reply = isJson ? await response.json() : {};
        return { status: response.status, ...reply };
    }

    return { id: user?.id, cookie: headers.cookie, send };
}

async function expectStatus(client, status, method, path, body) {
    const reply = await client.send(method, path, body);
    assert.equal(reply.status, status, `${method} ${path}: ${reply.message}`);
    return reply.data;
}

// Insert directly, because the free plan and upload limiter would slow the tests
async function insertListing(ownerId, status = "draft") {
    const { rows } = await pool.query(
        `INSERT INTO properties (owner_id, city_id, property_type_id, title, description,
            listing_type, price, currency, area_sqm, address, latitude, longitude,
            status, reviewed_by, reviewed_at)
         VALUES ($1, $2, $3, 'Test listing', 'Test description', 'sale', 100, 'USD', 90,
            'Test street', 33.9, 35.5, $4, $5, now()) RETURNING id`,
        [ownerId, listing.city_id, listing.property_type_id, status, adminId]
    );
    return rows[0].id;
}

async function insertImage(propertyId, type, order, isCover = false) {
    const { processImage, saveImage } = require("../src/services/storage.service.ts");
    const { key, url } = await saveImage(await processImage(await image(1200, 800), "standard"));
    const { rows } = await pool.query(
        `INSERT INTO property_images (property_id, image_url, public_id, image_type, sort_order, is_cover)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, image_url, public_id`,
        [propertyId, url, key, type, order, isCover]
    );
    return rows[0];
}

const subscribe = ownerId => pool.query(
    `INSERT INTO subscriptions (owner_id, plan_id, price, currency, duration_days,
        listing_limit, featured_limit, status, starts_at, ends_at)
     SELECT $1, id, price, currency, duration_days, listing_limit, featured_limit,
        'active', now() - interval '1 day', now() + interval '1 day'
     FROM subscription_plans WHERE code = 'premium'`, [ownerId]
);

const getStatus = async id =>
    (await pool.query("SELECT status FROM properties WHERE id = $1", [id])).rows[0].status;

before(async () => {
    testServer = await startTestServer();
    pool = testServer.pool;
    adminId = (await createClient("admin")).id;
    guest = await createClient();
    customer = await createClient("customer");

    const { rows } = await pool.query(
        `SELECT (SELECT id FROM cities WHERE name_en = 'Dubai') AS city_id,
                (SELECT id FROM property_types WHERE slug = 'villa') AS property_type_id`
    );
    listing = {
        ...rows[0],
        title: "Palm residence", description: "Quiet family home", address: "Palm Road",
        listing_type: "sale", price: "500000.125", currency: "USD", area_sqm: "300",
        bedrooms: 4, bathrooms: 3, latitude: 25.1, longitude: 55.1, amenity_ids: [1, 2, 2]
    };
});

beforeEach(async () => {
    owner = await createClient("owner");
    otherOwner = await createClient("owner");
});

after(() => testServer?.stop());

test("an owner creates a draft with exact price and unique amenities", async () => {
    const created = await expectStatus(owner, 201, "POST", "/properties", listing);
    assert.equal(created.status, "draft");

    const saved = await expectStatus(owner, 200, "GET", "/properties/mine/" + created.id);
    assert.equal(saved.price, "500000.125");
    assert.deepEqual(saved.amenities.map(amenity => amenity.id), [1, 2]);
    assert.equal(saved.owner_id, owner.id);
    await expectStatus(guest, 404, "GET", "/properties/" + created.id);
});

test("only owners can create listings", async () => {
    await expectStatus(guest, 401, "POST", "/properties", listing);
    await expectStatus(customer, 403, "POST", "/properties", listing);
});

test("invalid listing data is refused and nothing is saved", async () => {
    for (const change of [
        { price: "0" }, { price: "0.000" }, { price: "." }, { price: "1e5" }, { price: "-5" },
        { price: "1.1234" }, { price: 5 }, { area_sqm: "0" }, { title: "a" }, { bedrooms: -1 },
        { listing_type: "rent" }, { rent_period: "monthly" }, { longitude: null }, { latitude: 91 },
        { city_id: 99999 }, { property_type_id: 99999 }, { amenity_ids: [9999] }, { currency: "ZZZ" },
        { status: "approved" }, { owner_id: 1 }
    ]) await expectStatus(owner, 400, "POST", "/properties", { ...listing, ...change });

    const summary = await expectStatus(owner, 200, "GET", "/properties/mine/summary");
    assert.equal(summary.total, 0);
});

test("prices such as .5 and 0500 are stored correctly", async () => {
    for (const [price, stored] of [[".5", "0.500"], ["0500", "500.000"]]) {
        const { id } = await expectStatus(owner, 201, "POST", "/properties", { ...listing, price });
        assert.equal((await expectStatus(owner, 200, "GET", "/properties/mine/" + id)).price, stored);
    }
});

test("editing an approved listing requires a new review and records the price", async () => {
    const id = await insertListing(owner.id, "approved");
    await expectStatus(guest, 200, "GET", "/properties/" + id);

    const updated = await expectStatus(owner, 200, "PUT", "/properties/" + id, listing);
    assert.equal(updated.status, "draft");

    const saved = await expectStatus(owner, 200, "GET", "/properties/mine/" + id);
    assert.equal(saved.title, listing.title);
    await expectStatus(guest, 404, "GET", "/properties/" + id);

    const history = await expectStatus(owner, 200, "GET", `/properties/mine/${id}/price-history`);
    assert.deepEqual(history.map(row => row.price), ["100.000", "500000.125"]);
});

test("availability must match the listing type and status", async () => {
    const id = await insertListing(owner.id);
    const path = `/properties/${id}/availability`;
    await expectStatus(owner, 409, "PATCH", path, { availability: "sold" });
    await pool.query("UPDATE properties SET status = 'approved' WHERE id = $1", [id]);
    await expectStatus(owner, 400, "PATCH", path, { availability: "rented" });
    await expectStatus(owner, 200, "PATCH", path, { availability: "sold" });
    await expectStatus(guest, 404, "GET", "/properties/" + id);
});

test("another owner cannot read or change a listing", async () => {
    const id = await insertListing(owner.id);
    const photo = await insertImage(id, "standard", 0, true);
    const path = "/properties/" + id;

    await expectStatus(otherOwner, 404, "GET", "/properties/mine/" + id);
    await expectStatus(otherOwner, 404, "PUT", path, listing);
    await expectStatus(otherOwner, 404, "PATCH", path + "/availability", { availability: "available" });
    await expectStatus(otherOwner, 404, "POST", path + "/submit");
    await expectStatus(otherOwner, 404, "PATCH", path + "/images/order", { image_ids: [photo.id] });
    await expectStatus(otherOwner, 404, "PATCH", `${path}/images/${photo.id}/cover`);
    await expectStatus(otherOwner, 404, "DELETE", `${path}/images/${photo.id}`);
    await expectStatus(otherOwner, 404, "DELETE", path);

    const saved = await expectStatus(owner, 200, "GET", "/properties/mine/" + id);
    assert.equal(saved.title, "Test listing");
    assert.equal(saved.images.length, 1);
});

test("an archived listing stays in the database but cannot change", async () => {
    const id = await insertListing(owner.id, "approved");
    await expectStatus(owner, 200, "DELETE", "/properties/" + id);
    assert.equal(await getStatus(id), "archived");
    await expectStatus(owner, 409, "PUT", "/properties/" + id, listing);
});

test("uploads accept real photos and 2:1 panoramas only", async () => {
    const id = await insertListing(owner.id, "approved");
    const upload = (status, buffer, type, mime = "image/png") => {
        const form = new FormData();
        form.set("image_type", type);
        form.set("image", new Blob([buffer], { type: mime }), "photo.png");
        return expectStatus(owner, status, "POST", `/properties/${id}/images`, form);
    };
    const savedFiles = readdirSync(testServer.uploads).length;

    await upload(400, Buffer.from("not an image"), "standard");
    await upload(400, await image(50, 50), "standard", "image/gif");
    await upload(413, Buffer.alloc(10 * 1024 * 1024 + 1), "standard");
    await upload(400, await image(1200, 900), "panorama");
    assert.equal(readdirSync(testServer.uploads).length, savedFiles);
    assert.equal(await getStatus(id), "approved");

    assert.equal((await upload(201, await image(1024, 512), "panorama")).is_cover, false);
    assert.equal((await upload(201, await image(80, 60), "standard")).is_cover, true);
    assert.equal(await getStatus(id), "draft");
});

test("covers, order and deletion stay consistent", async () => {
    const id = await insertListing(owner.id);
    const first = await insertImage(id, "standard", 0, true);
    const panorama = await insertImage(id, "panorama", 1);
    const second = await insertImage(id, "standard", 2);
    const path = `/properties/${id}/images`;
    const getImages = async () =>
        (await expectStatus(owner, 200, "GET", "/properties/mine/" + id)).images;

    await expectStatus(owner, 400, "PATCH", `${path}/${panorama.id}/cover`);
    await expectStatus(owner, 200, "PATCH", `${path}/${second.id}/cover`);
    assert.deepEqual((await getImages()).filter(i => i.is_cover).map(i => i.id), [second.id]);

    for (const ids of [[first.id], [first.id, first.id, second.id], [first.id, second.id, 999999]]) {
        await expectStatus(owner, 400, "PATCH", path + "/order", { image_ids: ids });
    }
    const order = [second.id, panorama.id, first.id];
    await expectStatus(owner, 200, "PATCH", path + "/order", { image_ids: order });
    assert.deepEqual((await getImages()).map(i => i.id), order);

    await expectStatus(owner, 200, "DELETE", `${path}/${second.id}`);
    const remaining = await getImages();
    assert.deepEqual(remaining.map(i => i.id), [panorama.id, first.id]);
    assert.equal(remaining[1].is_cover, true);
    assert.ok(!readdirSync(testServer.uploads).includes(second.public_id));
});

test("a property accepts at most 20 images", async () => {
    const id = await insertListing(owner.id);
    await pool.query(
        `INSERT INTO property_images (property_id, image_url, public_id, sort_order)
         SELECT $1, 'x', gen_random_uuid(), n FROM generate_series(0, 19) n`, [id]
    );
    const form = new FormData();
    form.set("image", new Blob([await image(20, 20)], { type: "image/png" }), "photo.png");
    await expectStatus(owner, 409, "POST", `/properties/${id}/images`, form);
});

test("submission needs a cover photo and coordinates", async () => {
    const id = await insertListing(owner.id);
    const path = `/properties/${id}/submit`;
    await expectStatus(owner, 400, "POST", path);
    await insertImage(id, "standard", 0, true);

    await pool.query("UPDATE properties SET latitude = NULL, longitude = NULL WHERE id = $1", [id]);
    await expectStatus(owner, 400, "POST", path);
    await pool.query("UPDATE properties SET latitude = 0, longitude = 0 WHERE id = $1", [id]);
    assert.equal((await expectStatus(owner, 200, "POST", path)).status, "pending");
    await expectStatus(owner, 409, "POST", path);
});

test("drafts are free, but submitting uses the plan's listing quota", async () => {
    const ids = [];
    for (let i = 0; i < 5; i++) {
        const id = await insertListing(owner.id);
        await insertImage(id, "standard", 0, true);
        ids.push(id);
    }
    const submit = id => owner.send("POST", `/properties/${id}/submit`);

    // The free plan allows 3. Sent together, exactly 3 may pass.
    const replies = await Promise.all(ids.map(submit));
    assert.deepEqual(replies.map(reply => reply.status).sort(), [200, 200, 200, 403, 403]);
    assert.ok(replies.filter(r => r.status === 403).every(r => r.code === "LISTING_LIMIT_REACHED"));

    const summary = await expectStatus(owner, 200, "GET", "/properties/mine/summary");
    assert.equal(summary.used_listings, 3);

    await subscribe(owner.id);
    const refused = ids[replies.findIndex(reply => reply.status === 403)];
    assert.equal((await submit(refused)).status, 200);
});

test("search, map, details, photos and price history share one visibility rule", async () => {
    const id = await insertListing(owner.id, "approved");
    const photo = await insertImage(id, "standard", 0, true);
    const photoPath = photo.image_url.replace("/api/v1", "");
    await subscribe(owner.id);
    await pool.query("UPDATE properties SET featured_until = now() + interval '9 days' WHERE id = $1", [id]);

    async function expectVisible(visible) {
        for (const path of [
            "/properties?limit=100", "/properties/map?limit=100", "/properties/map/markers",
            "/properties/featured", "/properties/smart-search?q=listing&limit=100"
        ]) {
            const items = await expectStatus(guest, 200, "GET", path);
            assert.equal(items.some(item => item.id === id), visible, path);
        }
        const status = visible ? 200 : 404;
        await expectStatus(guest, status, "GET", "/properties/" + id);
        await expectStatus(guest, status, "GET", `/properties/${id}/price-history`);
        // A guest is asked to sign in before a private photo is refused
        await expectStatus(guest, visible ? 200 : 401, "GET", photoPath);
        await expectStatus(otherOwner, status, "GET", photoPath);
        const { insertPropertyView } = require("../src/repositories/propertyViews.repository.ts");
        assert.equal(await insertPropertyView(id), visible);
    }
    const update = (table, column, value) => pool.query(
        `UPDATE ${table} SET ${column} = $1 WHERE id = $2`,
        [value, table === "users" ? owner.id : id]
    );

    await expectVisible(true);
    for (const [table, column, hidden, visible] of [
        ["users", "role", "customer", "owner"],
        ["users", "status", "suspended", "active"],
        ["properties", "availability", "sold", "available"],
        ["properties", "status", "draft", "approved"],
        ["properties", "status", "pending", "approved"],
        ["properties", "status", "rejected", "approved"],
        ["properties", "status", "archived", "approved"]
    ]) {
        await update(table, column, hidden);
        await expectVisible(false);
        await update(table, column, visible);
    }
    await expectVisible(true);
});

test("dashboard totals cover every page and only this owner", async () => {
    for (const status of [...Array(8).fill("approved"), "pending", "pending", "draft"]) {
        await insertListing(owner.id, status);
    }
    const soldId = await insertListing(owner.id, "approved");
    await pool.query("UPDATE properties SET availability = 'sold' WHERE id = $1", [soldId]);
    const photo = await insertImage(soldId, "standard", 0, true);
    await insertListing(otherOwner.id, "approved");

    assert.deepEqual(await expectStatus(owner, 200, "GET", "/properties/mine/summary"), {
        total: 12, published: 8, pending: 2, used_listings: 11, total_views: 0, recent_views: 0,
        listing_limit: 3, plan_name_en: "Free", plan_name_ar: "مجاني"
    });

    const page = await owner.send("GET", "/properties/mine?limit=5&page=3");
    assert.equal(page.data.length, 2);
    assert.deepEqual(page.meta, { page: 3, limit: 5, total: 12, total_pages: 3 });

    const [row] = (await owner.send("GET", "/properties/mine?limit=1")).data;
    assert.equal(row.city_name_en, "Dubai");
    assert.equal(row.property_type_en, "Villa");
    assert.equal(row.cover_image_url, photo.image_url);

    await expectStatus(guest, 401, "GET", "/properties/mine/summary");
    await expectStatus(customer, 403, "GET", "/properties/mine/summary");
    await expectStatus(owner, 400, "GET", "/properties/mine?page=0");
    await expectStatus(owner, 400, "GET", "/properties/mine?limit=101");
});

test("dashboard plan and listing limit follow the active subscription", async () => {
    await subscribe(owner.id);
    await insertListing(owner.id, "archived");
    const summary = await expectStatus(owner, 200, "GET", "/properties/mine/summary");
    assert.equal(summary.plan_name_en, "Premium");
    assert.equal(summary.listing_limit, 15);
    assert.equal(summary.used_listings, 0);

    await pool.query("UPDATE subscriptions SET ends_at = now() - interval '1 hour' WHERE owner_id = $1", [owner.id]);
    const expired = await expectStatus(owner, 200, "GET", "/properties/mine/summary");
    assert.equal(expired.plan_name_en, "Free");
    assert.equal(expired.listing_limit, 3);
});

test("public details show the country and owner facts without personal data", async () => {
    const id = await insertListing(owner.id, "approved");
    await insertListing(owner.id, "draft");
    await pool.query("UPDATE users SET phone = '+96170000000' WHERE id = $1", [owner.id]);

    const details = await expectStatus(guest, 200, "GET", "/properties/" + id);
    assert.equal(details.country_name_en, "United Arab Emirates");
    assert.deepEqual(Object.keys(details.owner).sort(),
        ["business_name", "member_since", "published_listings"]);
    assert.equal(details.owner.business_name, null);
    assert.equal(details.owner.published_listings, 1);
    assert.doesNotMatch(JSON.stringify(details), /@example\.test|\+961|full_name|review_note/);
});

test("featured listings need a live promotion and an active subscription", async () => {
    const id = await insertListing(owner.id, "approved");
    const isFeatured = async () =>
        (await expectStatus(guest, 200, "GET", "/properties/featured")).some(item => item.id === id);
    const promote = time => pool.query(
        "UPDATE properties SET featured_until = now() + $2::interval WHERE id = $1", [id, time]
    );

    await promote("1 day");
    assert.equal(await isFeatured(), false);
    await subscribe(owner.id);
    assert.equal(await isFeatured(), true);
    await promote("-1 minute");
    assert.equal(await isFeatured(), false);
    await promote("1 day");
    assert.equal(await isFeatured(), true);

    for (const status of ["draft", "pending", "rejected", "archived"]) {
        await pool.query("UPDATE properties SET status = $2 WHERE id = $1", [id, status]);
        assert.equal(await isFeatured(), false, status);
    }
    await pool.query("UPDATE properties SET status = 'approved', availability = 'sold' WHERE id = $1", [id]);
    assert.equal(await isFeatured(), false);

    await pool.query("UPDATE properties SET availability = 'available' WHERE id = $1", [id]);
    await pool.query("UPDATE subscriptions SET ends_at = now() - interval '1 hour' WHERE owner_id = $1", [owner.id]);
    assert.equal(await isFeatured(), false);
});

test("views count guests and signed-in visitors, but not the owner or hidden listings", async () => {
    const id = await insertListing(owner.id, "approved");
    const draftId = await insertListing(owner.id);
    const view = async (client, propertyId = id) =>
        (await expectStatus(client, 200, "POST", `/properties/${propertyId}/views`)).recorded;

    assert.equal(await view(guest), true);
    assert.equal(await view(customer), true);
    assert.equal(await view(owner), false);
    assert.equal(await view(customer, draftId), false);
    assert.equal(await view(customer, 2000000000), false);

    // A suspended customer has no valid session, so the view counts as a guest
    const suspended = await createClient("customer");
    await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [suspended.id]);
    assert.equal(await view(suspended), true);

    const { rows } = await pool.query(
        "SELECT user_id FROM property_views WHERE property_id = ANY($1) ORDER BY id", [[id, draftId]]
    );
    assert.deepEqual(rows.map(row => row.user_id), [null, customer.id, null]);

    await expectStatus(customer, 400, "POST", "/properties/abc/views");
    // A signed-in session still needs its CSRF token
    const noToken = await fetch(`${testServer.url}/properties/${id}/views`,
        { method: "POST", headers: { cookie: customer.cookie } });
    assert.equal(noToken.status, 403);
});

test("the owner dashboard counts recent and total views of this owner's listings only", async () => {
    const first = await insertListing(owner.id, "approved");
    const second = await insertListing(owner.id, "approved");
    const othersListing = await insertListing(otherOwner.id, "approved");

    const secondCustomer = await createClient("customer");
    await expectStatus(secondCustomer, 200, "POST", `/properties/${first}/views`);
    await expectStatus(customer, 200, "POST", `/properties/${first}/views`);
    await expectStatus(customer, 200, "POST", `/properties/${othersListing}/views`);
    // An old view still counts in the total, but not in the last 30 days
    await pool.query(
        "INSERT INTO property_views (property_id, viewed_at) VALUES ($1, now() - interval '31 days')", [second]
    );
    // Archiving hides a listing, but its past views stay in the total
    await pool.query("UPDATE properties SET status = 'archived' WHERE id = $1", [second]);

    const summary = await expectStatus(owner, 200, "GET", "/properties/mine/summary");
    assert.equal(summary.total_views, 3);
    assert.equal(summary.recent_views, 2);

    const rows = await expectStatus(owner, 200, "GET", "/properties/mine?limit=10");
    const views = Object.fromEntries(rows.map(row => [row.id, row.recent_views]));
    assert.deepEqual(views, { [first]: 2, [second]: 0 });
});

test("one visitor cannot add many views to the same listing", async () => {
    const id = await insertListing(owner.id, "approved");
    const other = await insertListing(owner.id, "approved");
    const path = `/properties/${id}/views`;

    for (let i = 0; i < 10; i++) await expectStatus(customer, 200, "POST", path);
    const blocked = await customer.send("POST", path);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.code, "RATE_LIMITED");
    await expectStatus(customer, 200, "POST", `/properties/${other}/views`);
});

test("other modules can check who to contact about a public listing", async () => {
    const { getContactableProperty } = require("../src/services/properties.service.ts");
    const id = await insertListing(owner.id, "approved");
    const draftId = await insertListing(owner.id);

    assert.deepEqual(await getContactableProperty(id, customer.id),
        { id, owner_id: owner.id, title: "Test listing" });
    await assert.rejects(getContactableProperty(id, owner.id), { status: 409, code: "OWN_PROPERTY" });
    await assert.rejects(getContactableProperty(draftId, customer.id), { status: 404 });
});

test("replies follow the agreed team format", async () => {
    const allowed = ["success", "data", "meta", "message", "code", "errors", "status"];
    const id = await insertListing(owner.id, "approved");
    const photo = await insertImage(id, "standard", 0, true);

    const replies = [
        await owner.send("POST", "/properties", listing),
        await owner.send("PUT", "/properties/" + id, listing),
        await owner.send("GET", "/properties/mine"),
        await owner.send("DELETE", `/properties/${id}/images/${photo.id}`),
        await owner.send("DELETE", "/properties/" + id),
        await guest.send("GET", "/properties/smart-search?q=villa")
    ];
    for (const reply of replies) {
        assert.equal(reply.success, true, reply.message);
        assert.ok("data" in reply && !("message" in reply));
        assert.ok(Object.keys(reply).every(key => allowed.includes(key)));
    }

    const missing = await guest.send("GET", "/properties/2000000000");
    assert.deepEqual(missing,
        { status: 404, success: false, message: "Property not found", code: "NOT_FOUND" });
    const archived = await owner.send("PUT", "/properties/" + id, listing);
    assert.equal(archived.code, "ARCHIVED");
    const invalid = await owner.send("POST", "/properties", { ...listing, price: "x" });
    assert.equal(invalid.success, false);
    assert.equal(invalid.errors[0].field, "price");
});

test("photos have a small copy and caching never skips the access check", async () => {
    const id = await insertListing(owner.id, "approved");
    const photo = await insertImage(id, "standard", 0, true);
    const url = testServer.url + photo.image_url.replace("/api/v1", "");

    const full = await fetch(url);
    const small = await fetch(url + "?size=small");
    assert.equal((await sharp(Buffer.from(await full.arrayBuffer())).metadata()).width, 1200);
    assert.equal((await sharp(Buffer.from(await small.arrayBuffer())).metadata()).width, 640);
    assert.equal(small.headers.get("cache-control"), "private, no-cache");

    // Ask "has it changed?" in the same way as a browser
    const headers = {
        "If-None-Match": small.headers.get("etag"),
        "Cache-Control": "max-age=0"
    };
    assert.equal((await fetch(url + "?size=small", { headers })).status, 304);

    // An older photo has no small copy, so the full file is sent
    rmSync(join(testServer.uploads, photo.public_id.replace(".webp", "-small.webp")));
    const older = await fetch(url + "?size=small");
    assert.equal((await sharp(Buffer.from(await older.arrayBuffer())).metadata()).width, 1200);

    // The browser's saved copy is useless once the listing is private
    await pool.query("UPDATE properties SET status = 'draft' WHERE id = $1", [id]);
    assert.equal((await fetch(url + "?size=small", { headers })).status, 401);
    const mine = await fetch(url, { headers: { cookie: owner.cookie } });
    assert.equal(mine.status, 200);
    assert.equal(mine.headers.get("cache-control"), "private, no-store");
});

test("too many uploads give a JSON error for that owner only", async () => {
    const id = await insertListing(owner.id);
    const otherId = await insertListing(otherOwner.id);
    const upload = (client, propertyId) => {
        const form = new FormData();
        form.set("image", new Blob(["x"], { type: "image/png" }), "x.png");
        return client.send("POST", `/properties/${propertyId}/images`, form);
    };
    for (let i = 0; i < 12; i++) assert.equal((await upload(owner, id)).status, 400);

    const blocked = await upload(owner, id);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.success, false);
    assert.match(blocked.message, /Too many requests/);
    assert.equal((await upload(otherOwner, otherId)).status, 400);
});

test("oversized and malformed requests return clear client errors", async () => {
    const large = await owner.send("POST", "/properties", { ...listing, description: "x".repeat(2e6) });
    assert.equal(large.status, 413);
    assert.equal(large.success, false);
    const badUrl = await guest.send("GET", "/properties/%E0%A4%A");
    assert.equal(badUrl.status, 400);
    assert.equal(badUrl.message, "Invalid URL");
});

// Admin moderation locks the property, updates it, then notifies the owner
async function moderate(id, ownerId, pause = 0) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query("SELECT 1 FROM properties WHERE id = $1 FOR UPDATE", [id]);
        await delay(pause);
        await client.query(
            "UPDATE properties SET status = 'approved', reviewed_by = $2, reviewed_at = now() WHERE id = $1",
            [id, adminId]
        );
        await client.query(
            `INSERT INTO notifications (user_id, type, title, body)
             VALUES ($1, 'property_review', 'Approved', 'Approved')`, [ownerId]
        );
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

test("an owner edit waits for moderation instead of causing a deadlock", async () => {
    const id = await insertListing(owner.id, "pending");
    const moderation = moderate(id, owner.id, 500);
    await delay(150);
    const edit = expectStatus(owner, 200, "PUT", "/properties/" + id, listing);

    await Promise.all([moderation, edit]);
    assert.equal(await getStatus(id), "draft");
});

test("repeated moderation and owner actions finish without errors", async () => {
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push(await insertListing(owner.id, "pending"));

    await Promise.all(ids.flatMap(id => [
        moderate(id, owner.id, 30),
        expectStatus(owner, 200, "PUT", "/properties/" + id, listing),
        moderate(id, owner.id, 10)
    ]));

    const { rows } = await pool.query(
        "SELECT count(*)::int AS total FROM notifications WHERE user_id = $1", [owner.id]
    );
    assert.equal(rows[0].total, 10);
});
