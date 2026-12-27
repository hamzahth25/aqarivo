// Favorites, saved searches, viewings, messages, notifications and live updates
const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { io } = require("socket.io-client");

const { signIn, startTestServer } = require("./testServer.cjs");

let testServer, pool, admin, owner, customer, stranger, guest, place;
const sockets = [];

async function createClient(role) {
    const headers = {};
    let user;
    if (role) {
        const { rows } = await pool.query(
            `INSERT INTO users (full_name, email, password_hash, role)
             VALUES ('Test ' || $1, gen_random_uuid() || '@example.test', 'unused', $1) RETURNING *`, [role]
        );
        user = rows[0];
        const { cookie, csrfToken } = signIn(user);
        Object.assign(headers, { cookie, "X-CSRF-Token": csrfToken });
    }
    async function send(method, path, body) {
        const response = await fetch(testServer.url + path, {
            method,
            headers: { ...headers, ...(body ? { "Content-Type": "application/json" } : {}) },
            body: body && JSON.stringify(body)
        });
        return { status: response.status, ...(await response.json()) };
    }
    return { id: user?.id, cookie: headers.cookie, send };
}

async function expectStatus(client, status, method, path, body) {
    const reply = await client.send(method, path, body);
    assert.equal(reply.status, status, `${method} ${path}: ${reply.message}`);
    return reply.data;
}

async function insertListing(status = "approved", ownerId = owner.id) {
    const { rows } = await pool.query(
        `INSERT INTO properties (owner_id, city_id, property_type_id, title, description, listing_type,
            price, currency, area_sqm, bedrooms, address, latitude, longitude, status, reviewed_by, reviewed_at)
         VALUES ($1, $2, $3, 'Test villa', 'Quiet', 'sale', 100000, 'USD', 90, 3, 'Street', 25, 55, $4, $5, now())
         RETURNING id`,
        [ownerId, place.city_id, place.type_id, status, admin.id]
    );
    return rows[0].id;
}

const inHours = hours => new Date(Date.now() + hours * 3600_000).toISOString();

const notificationsOf = async (user, type) =>
    (await pool.query("SELECT * FROM notifications WHERE user_id = $1 AND type = $2 ORDER BY id", [user.id, type])).rows;

const approve = id => expectStatus(admin, 200, "PATCH", `/admin/properties/${id}/moderation`, { action: "approve" });

before(async () => {
    testServer = await startTestServer();
    pool = testServer.pool;
    [admin, owner, customer, stranger, guest] = await Promise.all(
        ["admin", "owner", "customer", "customer", undefined].map(createClient));
    place = (await pool.query(
        `SELECT (SELECT id FROM cities WHERE name_en = 'Dubai') AS city_id,
                (SELECT id FROM property_types WHERE slug = 'villa') AS type_id`)).rows[0];
});

after(async () => {
    sockets.forEach(socket => socket.close());
    await testServer?.stop();
});

test("only the right roles reach each module, and changes need a CSRF token", async () => {
    for (const path of ["/favorites", "/saved-searches", "/appointments", "/conversations", "/notifications"]) {
        await expectStatus(guest, 401, "GET", path);
    }
    await expectStatus(owner, 403, "GET", "/favorites");
    await expectStatus(owner, 403, "GET", "/saved-searches");
    await expectStatus(admin, 403, "GET", "/appointments");
    await expectStatus(admin, 403, "GET", "/conversations");
    await expectStatus(admin, 200, "GET", "/notifications");

    const id = await insertListing();
    const noToken = await fetch(`${testServer.url}/favorites/${id}`, { method: "PUT", headers: { cookie: customer.cookie } });
    assert.equal(noToken.status, 403);
});

test("favorites are private, have no duplicates and hide unpublished listings", async () => {
    const first = await insertListing();
    const second = await insertListing();
    const draft = await insertListing("draft");

    await expectStatus(customer, 200, "PUT", "/favorites/" + first);
    await expectStatus(customer, 200, "PUT", "/favorites/" + first);
    await expectStatus(customer, 200, "PUT", "/favorites/" + second);
    await expectStatus(customer, 404, "PUT", "/favorites/" + draft);
    await expectStatus(customer, 400, "PUT", "/favorites/abc");

    const saved = await expectStatus(customer, 200, "GET", "/favorites");
    assert.deepEqual(saved.map(item => item.id), [second, first]);
    assert.equal(saved[0].city_name_en, "Dubai");
    assert.deepEqual(await expectStatus(stranger, 200, "GET", "/favorites"), []);

    await pool.query("UPDATE properties SET availability = 'sold' WHERE id = $1", [second]);
    assert.deepEqual((await expectStatus(customer, 200, "GET", "/favorites")).map(item => item.id), [first]);

    await expectStatus(customer, 200, "DELETE", "/favorites/" + first);
    assert.deepEqual(await expectStatus(customer, 200, "GET", "/favorites/ids"), [second]);
});

test("saved searches validate their filters and belong to one customer", async () => {
    const search = await expectStatus(customer, 201, "POST", "/saved-searches",
        { name: "Dubai villas", filters: { city_id: String(place.city_id), min_bedrooms: "3" } });
    assert.equal(search.alerts_enabled, true);

    await expectStatus(customer, 400, "POST", "/saved-searches", { name: "Bad", filters: { unknown: "1" } });
    // A price needs a currency, exactly as in the search itself
    await expectStatus(customer, 400, "POST", "/saved-searches", { name: "Bad", filters: { min_price: "5" } });

    await expectStatus(stranger, 404, "PATCH", "/saved-searches/" + search.id, { alerts_enabled: false });
    await expectStatus(stranger, 404, "DELETE", "/saved-searches/" + search.id);
    await expectStatus(customer, 200, "PATCH", "/saved-searches/" + search.id, { alerts_enabled: false });
    await expectStatus(customer, 200, "DELETE", "/saved-searches/" + search.id);
});

test("approving a listing alerts matching searches once, and favorites when the price changed", async () => {
    const searcher = await createClient("customer");
    const other = await createClient("customer");
    const filters = { city_id: String(place.city_id), min_bedrooms: "3" };
    await expectStatus(searcher, 201, "POST", "/saved-searches", { name: "Villas", filters });
    await expectStatus(searcher, 201, "POST", "/saved-searches", { name: "Also villas", filters: { listing_type: "sale" } });
    await expectStatus(other, 201, "POST", "/saved-searches", { name: "Rentals", filters: { listing_type: "rent" } });

    const id = await insertListing("pending");
    await approve(id);
    assert.equal((await notificationsOf(searcher, "saved_search")).length, 1);
    assert.equal((await notificationsOf(other, "saved_search")).length, 0);

    // Approved again with the same price: no second alert of any kind
    await expectStatus(searcher, 200, "PUT", "/favorites/" + id);
    await pool.query("UPDATE properties SET status = 'pending' WHERE id = $1", [id]);
    await approve(id);
    assert.equal((await notificationsOf(searcher, "price_change")).length, 0);
    assert.equal((await notificationsOf(searcher, "saved_search")).length, 1);

    await pool.query("UPDATE properties SET price = 90000, status = 'pending' WHERE id = $1", [id]);
    await approve(id);
    await pool.query("UPDATE properties SET status = 'pending' WHERE id = $1", [id]);
    await approve(id);
    const alerts = await notificationsOf(searcher, "price_change");
    assert.equal(alerts.length, 1);
    assert.match(alerts[0].body, /90000 USD/);
    assert.equal(alerts[0].payload.propertyId, id);
});

test("viewings follow their rules from request to completion", async () => {
    const id = await insertListing();
    const request = { property_id: id, starts_at: inHours(24), note: "Morning please" };

    await expectStatus(owner, 403, "POST", "/appointments", request);
    await expectStatus(customer, 400, "POST", "/appointments", { ...request, starts_at: inHours(-1) });
    await expectStatus(customer, 404, "POST", "/appointments", { ...request, property_id: await insertListing("draft") });

    // Two identical requests sent together: one passes
    const replies = await Promise.all([1, 2].map(() => customer.send("POST", "/appointments", request)));
    assert.deepEqual(replies.map(reply => reply.status).sort(), [201, 409]);
    const appointment = replies.find(reply => reply.status === 201).data;
    const path = "/appointments/" + appointment.id;

    assert.equal((await notificationsOf(owner, "appointment")).at(-1).title, "Viewing requested");
    const [seenByOwner] = await expectStatus(owner, 200, "GET", "/appointments");
    assert.equal(seenByOwner.is_owner, true);
    assert.equal(seenByOwner.other_name, "Test customer");
    assert.equal(seenByOwner.note, "Morning please");

    await expectStatus(stranger, 404, "PATCH", path, { status: "cancelled" });
    await expectStatus(customer, 403, "PATCH", path, { status: "confirmed" });
    await expectStatus(owner, 409, "PATCH", path, { status: "completed" });
    await expectStatus(owner, 200, "PATCH", path, { status: "confirmed" });
    assert.equal((await notificationsOf(customer, "appointment")).at(-1).title, "Viewing confirmed");

    // Someone else cannot be confirmed for the same time
    const clash = await expectStatus(stranger, 201, "POST", "/appointments", request);
    const taken = await owner.send("PATCH", "/appointments/" + clash.id, { status: "confirmed" });
    assert.equal(taken.status, 409);
    assert.equal(taken.code, "TIME_TAKEN");
    await expectStatus(owner, 200, "PATCH", "/appointments/" + clash.id, { status: "rejected" });

    // Only a viewing that has ended can be completed
    await expectStatus(owner, 409, "PATCH", path, { status: "completed" });
    await pool.query("UPDATE appointments SET starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour' WHERE id = $1", [appointment.id]);
    await expectStatus(owner, 200, "PATCH", path, { status: "completed" });
    await expectStatus(customer, 409, "PATCH", path, { status: "cancelled" });
});

test("messages reach both sides only, and unread counts go down after reading", async () => {
    const id = await insertListing();
    const buyer = await createClient("customer");
    const seller = await createClient("owner");
    await pool.query("UPDATE properties SET owner_id = $1 WHERE id = $2", [seller.id, id]);

    await expectStatus(seller, 403, "POST", "/conversations", { property_id: id });
    const { id: chat } = await expectStatus(buyer, 201, "POST", "/conversations", { property_id: id });
    assert.equal((await expectStatus(buyer, 201, "POST", "/conversations", { property_id: id })).id, chat);

    const path = `/conversations/${chat}/messages`;
    await expectStatus(buyer, 400, "POST", path, { body: "   " });
    // Quick messages from both sides at once must not deadlock
    await Promise.all([1, 2, 3].flatMap(n => [
        expectStatus(buyer, 201, "POST", path, { body: "Question " + n }),
        expectStatus(seller, 201, "POST", path, { body: "Answer " + n })
    ]));

    for (const [method, url, body] of [["GET", path], ["POST", path, { body: "Hi" }], ["PATCH", `/conversations/${chat}/read`]]) {
        await expectStatus(stranger, 404, method, url, body);
    }

    assert.deepEqual(await expectStatus(seller, 200, "GET", "/notifications/unread"), { notifications: 1, messages: 3 });
    const [conversation] = await expectStatus(seller, 200, "GET", "/conversations");
    assert.equal(conversation.unread, 3);
    assert.equal(conversation.other_name, "Test customer");

    await expectStatus(seller, 200, "PATCH", `/conversations/${chat}/read`);
    assert.deepEqual(await expectStatus(seller, 200, "GET", "/notifications/unread"), { notifications: 0, messages: 0 });

    const all = await expectStatus(buyer, 200, "GET", path);
    assert.equal(all.length, 6);
    const older = await expectStatus(buyer, 200, "GET", `${path}?limit=2&before=${all[3].id}`);
    assert.deepEqual(older.map(message => message.id), [all[1].id, all[2].id]);

    await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [seller.id]);
    await expectStatus(buyer, 409, "POST", path, { body: "Still there?" });
});

test("notifications are private and can be marked as read", async () => {
    const user = await createClient("customer");
    await pool.query(
        `INSERT INTO notifications (user_id, type, title, body)
         SELECT $1, 'subscription', 'Note ' || n, 'Text' FROM generate_series(1, 3) n`, [user.id]);

    const page = await user.send("GET", "/notifications?limit=2");
    assert.deepEqual(page.data.map(item => item.title), ["Note 3", "Note 2"]);
    assert.deepEqual(page.meta, { page: 1, limit: 2, total: 3, total_pages: 2 });

    await expectStatus(stranger, 404, "PATCH", "/notifications/" + page.data[0].id);
    await expectStatus(user, 200, "PATCH", "/notifications/" + page.data[0].id);
    assert.equal((await expectStatus(user, 200, "GET", "/notifications/unread")).notifications, 2);
    await expectStatus(user, 200, "PATCH", "/notifications");
    assert.equal((await expectStatus(user, 200, "GET", "/notifications/unread")).notifications, 0);
});

function connect(cookie, origin = "http://localhost:5173") {
    const socket = io(new URL(testServer.url).origin, {
        transports: ["websocket"], reconnection: false, forceNew: true, extraHeaders: { origin, ...(cookie ? { cookie } : {}) }
    });
    sockets.push(socket);
    return socket;
}

test("live updates need a session and our own website, and reach only the right user", async () => {
    await once(connect(undefined), "connect_error");
    await once(connect(customer.cookie, "https://evil.example"), "connect_error");

    const ownerSocket = connect(owner.cookie);
    const strangerSocket = connect(stranger.cookie);
    await Promise.all([once(ownerSocket, "connect"), once(strangerSocket, "connect")]);
    let leaked = false;
    strangerSocket.onAny(() => { leaked = true; });

    const { id: chat } = await expectStatus(customer, 201, "POST", "/conversations", { property_id: await insertListing() });
    const received = once(ownerSocket, "message");
    await expectStatus(customer, 201, "POST", `/conversations/${chat}/messages`, { body: "Secret text" });

    // Only the ID travels here. The text is loaded through the API.
    assert.deepEqual((await received)[0], { conversationId: chat });
    assert.equal(leaked, false);
});
