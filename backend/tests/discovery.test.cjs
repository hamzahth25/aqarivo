const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");

const { signIn, startTestServer } = require("./testServer.cjs");

let testServer, pool, base;

before(async () => {
    testServer = await startTestServer();
    pool = testServer.pool;
    base = testServer.url + "/properties";
    await pool.query(readFileSync("tests/discovery.sql", "utf8"));
});

after(() => testServer?.stop());

async function get(path = "", status = 200, headers = {}) {
    const response = await fetch(base + path, { headers });
    const body = await response.json();
    assert.equal(response.status, status, path + " " + body.message);
    assert.equal(body.success, status === 200);
    return body;
}

async function expectIds(query, ids) {
    const { data } = await get("?" + query);
    assert.deepEqual(data.map(card => card.id), ids, query);
}

test("only available approved listings owned by active owners appear", async () => {
    const { data, meta } = await get();
    assert.deepEqual(data.map(card => card.id), [5, 4, 3, 2, 1]);
    assert.deepEqual(meta, { page: 1, limit: 20, total: 5, total_pages: 1 });
    const card = data.at(-1);
    assert.equal(card.cover_image_url, "/api/v1/media/cover.webp");
    assert.equal(data[0].cover_image_url, null);
    assert.equal(card.price, "150000.125");
    assert.equal(card.city_name_en, "Beirut");
    assert.equal(card.country_name_ar, "لبنان");
    assert.equal(card.property_type_en, "Apartment");
    assert.equal(card.is_verified, true);
    for (const key of ["review_note", "owner_id", "address", "description", "email"]) {
        assert.ok(!(key in card));
    }
});

test("literal search across bilingual names and property text", async () => {
    for (const term of ["beIRut", "بيروت", "Harbour", "terrace", "Cedar Street", "100%"]) {
        await expectIds("q=" + encodeURIComponent(term), [1]);
    }
    await expectIds("q=شقة", [5, 4, 3, 1]);
    await expectIds("q=Lebanon", [5, 4, 3, 1]);
    await expectIds("q=_", []);
    await expectIds("q=" + encodeURIComponent("' OR TRUE --"), []);
});

test("combined inclusive ranges, location, type, all amenities and verification", async () => {
    const { rows } = await pool.query("SELECT id FROM cities WHERE name_en = 'Beirut'");
    const city = rows[0].id;
    await expectIds(`q=harbour&country_id=1&city_id=${city}&property_type_id=1&listing_type=sale` +
        "&currency=usd&min_price=150000.125&max_price=150000.125&min_area=120&max_area=120" +
        "&min_bedrooms=2&max_bedrooms=2&min_bathrooms=1&max_bathrooms=1&amenity_ids=2,1,2&verified=true", [1]);
    await expectIds("amenity_ids=1,2", [1]);
    await expectIds(`country_id=2&city_id=${city}`, []);
    await expectIds("property_type_id=2", [2]);
    await expectIds("verified=false&max_bedrooms=0", [5]);
    await expectIds("currency=LBP", [5]);
    await expectIds("listing_type=rent&currency=USD&rent_period=monthly&max_price=800", [3]);
    await expectIds("listing_type=rent&currency=USD&rent_period=yearly", [4]);
});

test("stable sorting, page boundaries and filtered totals", async () => {
    const sale = "currency=USD&listing_type=sale&sort=";
    await expectIds(sale + "price_asc", [2, 1]);
    await expectIds(sale + "price_desc", [1, 2]);
    await expectIds("sort=oldest&limit=2", [1, 2]);
    await expectIds("sort=area_desc", [2, 1, 4, 3, 5]);
    await expectIds("sort=area_asc&page=2&limit=2", [3, 1]);
    const result = await get("?listing_type=sale&page=3&limit=2");
    assert.deepEqual(result.data, []);
    assert.deepEqual(result.meta, { page: 3, limit: 2, total: 3, total_pages: 2 });
});

test("malformed, incompatible and repeated parameters return 400", async () => {
    for (const query of [
        "limit=101", "page=0", "page=1&page=2", "city_id=-1", "country_id=2147483648",
        "sort=price_asc", "listing_type=rent&currency=USD&min_price=1", "currency=ZZZ",
        "currency=USD&listing_type=sale&min_price=9999999999999.999&max_price=9999999999999.998",
        "max_price=1.1234", "listing_type=sale&rent_period=monthly", "verified=1",
        "amenity_ids=1,x", "min_area=20&max_area=10", "min_bedrooms=2&max_bedrooms=1",
        "max_bathrooms=-1", "sort=title", "status=draft", "q=%20", "q=%00"
    ]) await get("?" + query, 400);
});

test("owner and detail routes keep their access rules", async () => {
    await get("/mine", 401);
    await get("/mine/1", 401);
    assert.equal((await get("/1")).data.id, 1);
    await get("/6", 404);
    await get("/invalid", 400);
});

test("map returns public coordinates only and leaves ordinary cards unchanged", async () => {
    const { data, meta } = await get("/map");
    assert.deepEqual(data.map(item => item.id), [4, 3, 2, 1]);
    assert.equal(meta.total, 4);
    assert.equal(data.at(-1).latitude, 33.9);
    assert.equal(data.at(-1).longitude, 35.5);
    assert.equal(data.at(-1).cover_image_url, "/api/v1/media/cover.webp");
    assert.ok(!("latitude" in (await get()).data[0]));
});

test("inclusive map viewport combines search, price, amenities, sorting and pagination", async () => {
    const bounds = "/map?south=33.56&north=33.9&west=35.37&east=35.5";
    const page = await get(bounds + "&sort=oldest&page=2&limit=1");
    assert.deepEqual(page.data.map(item => item.id), [3]);
    assert.equal(page.meta.total, 3);
    const result = await get(bounds + "&q=بيروت&verified=true&amenity_ids=1,2" +
        "&listing_type=sale&currency=USD&max_price=150000.125&property_type_id=1");
    assert.deepEqual(result.data.map(item => item.id), [1]);
    assert.deepEqual((await get("/map?south=-90&north=0&west=-180&east=0")).data, []);
});

test("map rejects invalid bounds and incompatible discovery filters", async () => {
    for (const query of [
        "north=10", "south=0&north=91&west=1&east=2", "south=-91&north=0&west=0&east=1",
        "south=0&north=1&west=-181&east=0", "south=0&north=1&west=0&east=181",
        "south=1&north=1&west=0&east=1", "south=0&north=1&west=2&east=1",
        "south=abc&north=1&west=0&east=1", "south=0&south=1&north=2&west=0&east=1",
        "max_price=10", "currency=ZZZ", "isMap=true", "limit=101"
    ]) await get("/map?" + query, 400);
    await get("?north=10", 400);
});

test("history returns exact trigger prices in chronological order with pricing context", async () => {
    const { data } = await get("/1/price-history");
    assert.deepEqual(data.map(row => row.price), ["150000.125", "145000.010", "150000.125"]);
    assert.deepEqual(Object.keys(data[0]).sort(),
        ["changed_at", "currency", "listing_type", "price", "rent_period"]);
    assert.ok(data.every(row => row.currency === "USD" && Number.isFinite(Date.parse(row.changed_at))));
    const rental = (await get("/3/price-history")).data;
    assert.equal(rental.length, 1);
    assert.equal(rental[0].rent_period, "monthly");
    assert.equal(rental[0].listing_type, "rent");
});

test("public history hides all nonpublic fixtures and rejects invalid IDs", async () => {
    for (let id = 6; id <= 13; id++) await get("/" + id + "/price-history", 404);
    await get("/999/price-history", 404);
    await get("/0/price-history", 400);
    await get("/invalid/price-history", 400);
});

test("owner history checks sessions, role, status and ownership", async () => {
        const { rows } = await pool.query("SELECT * FROM users ORDER BY id");
    const headers = rows.map(user => ({ cookie: signIn(user).cookie }));
    const [owner, suspended, admin, other, customer] = headers;
    const draft = "/mine/6/price-history";
    await get(draft, 401);
    for (const user of [suspended, admin, customer]) await get(draft, 403, user);
    await get(draft, 404, other);
    await get("/mine/1/price-history", 404, other);
    await get("/mine/bad/price-history", 400, owner);
    assert.equal((await get(draft, 200, owner)).data[0].price, "100.000");
    await get("/mine/9/price-history", 200, owner);
    await get("/6/price-history", 404, owner);
});

test("smart search reports keyword fallback and preserves bilingual discovery results", async () => {
    for (const query of [
        "q=Private%20terrace&verified=true&amenity_ids=1,2",
        "q=شقة&sort=oldest&page=2&limit=1",
        "q=Quiet&listing_type=rent&rent_period=monthly&currency=USD&max_price=800"
    ]) {
        const result = await get("/smart-search?" + query);
        const { search, ...page } = result.meta;
        assert.deepEqual(search, {
            mode: "keyword", ai_used: false, fallback_reason: "provider_not_configured"
        });
        assert.deepEqual({ ...result, meta: page }, await get("?" + query));
        assert.equal(result.data.length, 1);
    }
});

test("fallback never invents matches or exposes hidden listings", async () => {
    for (const q of ["Hidden", "Find me a villa under $900 in Beirut", "' OR TRUE --"]) {
        const result = await get("/smart-search?q=" + encodeURIComponent(q));
        assert.equal(result.meta.search.ai_used, false);
        assert.deepEqual(result.data, []);
        assert.equal(result.meta.total, 0);
    }
});

test("smart search requires one bounded query and valid discovery options", async () => {
    for (const query of [
        "", "q=", "q=%20", "q=a&q=b", "q=a%00b", "q=a%0Ab", "q=" + "a".repeat(121),
        "q=home&status=draft", "q=home&max_price=500", "q=home&currency=ZZZ",
        "q=home&limit=101", "q=home&ai_used=true"
    ]) await get("/smart-search?" + query, 400);
    await get("/smart-search?q=" + "a".repeat(120));
});

test("map includes the exact viewport edge and excludes a point just outside", async () => {
    const bounds = "/map?south=33.9&north=34&west=35.5&east=36";
    assert.deepEqual((await get(bounds)).data.map(item => item.id), [1]);
    assert.deepEqual((await get(bounds.replace("35.5", "35.500001"))).data, []);
});

test("public and owner histories agree across separately committed price changes", async () => {
        const { rows } = await pool.query("SELECT * FROM users WHERE id = 1");
    const { cookie } = signIn(rows[0]);
    await pool.query("UPDATE properties SET price = 128000.375 WHERE id = 2");
    const history = (await get("/2/price-history")).data;
    assert.deepEqual(history.map(row => row.price), ["130000.000", "128000.375"]);
    assert.ok(Date.parse(history[0].changed_at) < Date.parse(history[1].changed_at));
    assert.deepEqual((await get("/mine/2/price-history", 200, { cookie })).data, history);
});

test("every search word must match, in any order and any field", async () => {
    for (const q of ["harbour beirut", "beirut harbour", "Apartment in Beirut", "terrace, lebanon",
        "شقة بيروت", "شقة في بيروت", "بيروت apartment"]) {
        await expectIds("q=" + encodeURIComponent(q), [1]);
    }
    await expectIds("q=villa+dubai", [2]);
    await expectIds("q=villa+beirut", []);
    await get("?q=in");
});

test("Arabic search ignores common spelling differences", async () => {
    for (const q of ["شقه", "شُقّة", "شقـــة"]) {
        await expectIds("q=" + encodeURIComponent(q), [5, 4, 3, 1]);
    }
    await expectIds("q=" + encodeURIComponent("الامارات دبى"), [2]);
});

test("price filters accept the forms a number input can send", async () => {
    const sale = "currency=USD&listing_type=sale&sort=price_asc&min_price=";
    await expectIds(sale + ".5", [2, 1]);
    await expectIds(sale + "0140000", [1]);
    for (const price of [".", "1e5", "-1", "1.1234", ""]) {
        await get("?" + sale + price, 400);
    }
    await get("?" + sale + "9&max_price=010");
    await get("?" + sale + "10&max_price=09", 400);
});

test("map markers include every match, not only one page", async () => {
    const markers = await get("/map/markers?limit=1&page=2&sort=oldest");
    assert.deepEqual(markers.data.map(item => item.id), [1, 2, 3, 4]);
    assert.equal(markers.meta.total, 4);
    assert.deepEqual(Object.keys(markers.data[0]).sort(), [
        "currency", "id", "latitude", "listing_type", "longitude", "price", "rent_period", "title"
    ]);
    const filtered = await get("/map/markers?q=" + encodeURIComponent("شقة") +
        "&south=33.5&north=33.6&west=35&east=36");
    assert.deepEqual(filtered.data.map(item => item.id), [4, 3]);
    await get("/map/markers?north=10", 400);
});

// Keep this test last, because it uses the whole request allowance
test("too many public requests give a JSON 429 response", async () => {
    let blocked;
    for (let i = 0; i < 10 && !blocked; i++) {
        const replies = await Promise.all(
            Array.from({ length: 40 }, () => fetch(base + "/invalid"))
        );
        blocked = replies.find(reply => reply.status === 429);
    }
    assert.ok(blocked);
    assert.equal((await blocked.json()).success, false);
});
