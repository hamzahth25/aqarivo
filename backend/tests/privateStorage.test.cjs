const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { existsSync, readdirSync } = require("node:fs");
const { join, resolve } = require("node:path");
const sharp = require("sharp");

const { signIn, startTestServer } = require("./testServer.cjs");

// The team server shares backend/uploads publicly for profile avatars.
// Property photos must only be reachable through /api/v1/media.
const PUBLIC_UPLOADS = resolve(__dirname, "../uploads");

let testServer, pool, admin, guest, listing;
const savedKeys = [];

const photo = () => sharp({
    create: { width: 1200, height: 800, channels: 3, background: "#abc" }
}).png().toBuffer();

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

        if (method !== "GET" && csrfToken) requestHeaders["X-CSRF-Token"] = csrfToken;

        const response = await fetch(testServer.url + path, { method, headers: requestHeaders, body });
        const reply = response.headers.get("content-type")?.includes("json") ? await response.json() : {};
        return { status: response.status, ...reply };
    }

    return { id: user?.id, cookie: headers.cookie, send };
}

// A draft listing with one photo uploaded through the real API
async function listingWithPhoto(owner) {
    const { rows } = await pool.query(
        `INSERT INTO properties (owner_id, city_id, property_type_id, title, description,
            listing_type, price, currency, area_sqm, address, latitude, longitude, status)
         VALUES ($1, $2, $3, 'Storage test', 'Storage test', 'sale', 100, 'USD', 90,
            'Test street', 25.1, 55.1, 'draft') RETURNING id`,
        [owner.id, listing.city_id, listing.property_type_id]
    );
    const id = rows[0].id;

    const form = new FormData();
    form.append("image_type", "standard");
    form.append("image", new Blob([await photo()], { type: "image/png" }), "photo.png");
    const reply = await owner.send("POST", `/properties/${id}/images`, form);
    assert.equal(reply.status, 201, reply.message);

    const key = reply.data.public_id;
    savedKeys.push(key);
    return { id, key, mediaUrl: testServer.url + reply.data.image_url.replace("/api/v1", "") };
}

// Every way a direct link could reach the file without the access check
function directUrls(key) {
    const root = testServer.url.replace("/api/v1", "");
    const small = key.replace(".webp", "-small.webp");
    return [
        `/uploads/properties/${key}`,
        `/uploads/properties/${small}`,
        `/uploads/demo/${key}`,
        `/uploads/${key}`,
        `/storage/properties/${key}`,
        `/api/v1/uploads/properties/${key}`,
        `/uploads/%2e%2e/storage/properties/${key}`,
        `/uploads/..%2fstorage%2fproperties%2f${key}`,
        `/uploads/%2e%2e%2fstorage%2fproperties%2f${key}`
    ].map(path => root + path);
}

async function expectNoDirectAccess(key, cookie) {
    for (const url of directUrls(key)) {
        const response = await fetch(url, { headers: cookie ? { cookie } : {} });
        const type = response.headers.get("content-type") ?? "";
        assert.ok(response.status >= 400, `${url} answered ${response.status}`);
        assert.ok(!type.startsWith("image/"), `${url} sent an image`);
    }
}

before(async () => {
    testServer = await startTestServer();
    pool = testServer.pool;

    // Use the real default folder instead of the temporary one
    process.env.LOCAL_STORAGE_DIR = "";

    admin = await createClient("admin");
    guest = await createClient();
    const { rows } = await pool.query(
        `SELECT (SELECT id FROM cities WHERE name_en = 'Dubai') AS city_id,
                (SELECT id FROM property_types WHERE slug = 'villa') AS property_type_id`
    );
    listing = rows[0];
});

after(async () => {
    process.env.LOCAL_STORAGE_DIR = "";
    const { removeImage } = require("../src/services/storage.service.ts");
    for (const key of savedKeys) await removeImage(key);
    await testServer?.stop();
});

test("photos are not saved inside the public uploads folder", async () => {
    const owner = await createClient("owner");
    const { key } = await listingWithPhoto(owner);
    const { getStoragePath } = require("../src/services/storage.service.ts");

    const saved = getStoragePath(key);
    assert.ok(existsSync(saved));
    assert.ok(!resolve(saved).toLowerCase().startsWith(PUBLIC_UPLOADS.toLowerCase() + "\\"), saved);
    assert.ok(!resolve(saved).toLowerCase().startsWith(PUBLIC_UPLOADS.toLowerCase() + "/"), saved);
    if (existsSync(PUBLIC_UPLOADS)) {
        const all = readdirSync(PUBLIC_UPLOADS, { recursive: true }).map(String);
        assert.ok(!all.some(name => name.endsWith(key)), "photo found under backend/uploads");
    }
});

test("direct links never expose hidden listings' photos", async () => {
    const hidden = [
        ["draft", "UPDATE properties SET status = 'draft' WHERE id = $1"],
        ["pending", "UPDATE properties SET status = 'pending' WHERE id = $1"],
        ["rejected", "UPDATE properties SET status = 'rejected', reviewed_by = $2, reviewed_at = now() WHERE id = $1"],
        ["archived", "UPDATE properties SET status = 'archived' WHERE id = $1"],
        ["suspended owner", "UPDATE properties SET status = 'approved', reviewed_by = $2, reviewed_at = now() WHERE id = $1"]
    ];

    for (const [name, sql] of hidden) {
        const owner = await createClient("owner");
        const otherOwner = await createClient("owner");
        const { id, key, mediaUrl } = await listingWithPhoto(owner);

        await pool.query(sql, sql.includes("$2") ? [id, admin.id] : [id]);
        if (name === "suspended owner") {
            await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [owner.id]);
        }

        // No direct link works, signed in or not
        await expectNoDirectAccess(key);
        await expectNoDirectAccess(key, otherOwner.cookie);
        await expectNoDirectAccess(key, admin.cookie);

        // The media route still applies the access rules
        assert.equal((await fetch(mediaUrl)).status, 401, `${name}: guest`);
        assert.equal((await fetch(mediaUrl, { headers: { cookie: otherOwner.cookie } })).status, 404, `${name}: other owner`);
        assert.equal((await fetch(mediaUrl, { headers: { cookie: admin.cookie } })).status, 200, `${name}: admin`);
        const mine = await fetch(mediaUrl, { headers: { cookie: owner.cookie } });
        assert.equal(mine.status === 200, name !== "suspended owner", `${name}: owner got ${mine.status}`);
    }
});

test("public photos are served only through the media route", async () => {
    const owner = await createClient("owner");
    const { id, key, mediaUrl } = await listingWithPhoto(owner);
    await pool.query(
        "UPDATE properties SET status = 'approved', reviewed_by = $2, reviewed_at = now() WHERE id = $1",
        [id, admin.id]
    );

    const response = await fetch(mediaUrl);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/webp");
    await expectNoDirectAccess(key);
});

test("a storage folder inside the public uploads folder is refused", async () => {
    const { processImage, removeImage, saveImage } = require("../src/services/storage.service.ts");
    const image = await processImage(await photo(), "standard");
    const filesIn = folder => existsSync(folder) ? readdirSync(folder, { recursive: true }).length : 0;
    const before = filesIn(PUBLIC_UPLOADS);

    for (const folder of [
        PUBLIC_UPLOADS,
        join(PUBLIC_UPLOADS, "properties"),
        join(PUBLIC_UPLOADS, "demo"),
        "uploads/demo",
        PUBLIC_UPLOADS.toUpperCase()
    ]) {
        process.env.LOCAL_STORAGE_DIR = folder;
        await assert.rejects(saveImage(image), /public uploads folder/, folder);
    }
    assert.equal(filesIn(PUBLIC_UPLOADS), before, "a file was written to backend/uploads");

    // A folder that only starts with the same letters is allowed
    process.env.LOCAL_STORAGE_DIR = PUBLIC_UPLOADS + "-private";
    const { key } = await saveImage(image);
    await removeImage(key);
    process.env.LOCAL_STORAGE_DIR = "";
});
