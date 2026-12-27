const { before, after, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");

const { startTestServer } = require("./testServer.cjs");

const TEST_KEY = "test-key-not-real";
const realFetch = globalThis.fetch;
let testServer, aiCalls, mockGemini;

before(async () => {
    testServer = await startTestServer();
    await testServer.pool.query(readFileSync("tests/discovery.sql", "utf8"));

    // Local requests are real. Gemini is always replaced, so no request
    // can leave this computer and no AI quota is used.
    globalThis.fetch = async (url, options) => {
        const address = String(url);
        if (address.startsWith(testServer.url)) return realFetch(url, options);

        assert.ok(address.startsWith("https://generativelanguage.googleapis.com/"), address);
        aiCalls.push({ url: address, options });
        return mockGemini(options);
    };
});

beforeEach(() => {
    process.env.GEMINI_API_KEY = TEST_KEY;
    process.env.GEMINI_MODEL = "test-model";
    aiCalls = [];
    mockGemini = () => assert.fail("Unexpected AI request");
});

after(async () => {
    globalThis.fetch = realFetch;
    await testServer?.stop();
});

const reply = (text, finishReason = "STOP") => Response.json({
    candidates: [{ finishReason, content: { parts: [{ text }] } }]
});
const answer = filters => () => reply(JSON.stringify(filters));

async function search(text, extra = "", status = 200) {
    const response = await fetch(
        testServer.url + "/properties/smart-search?q=" + encodeURIComponent(text) + extra
    );
    const body = await response.json();
    assert.equal(response.status, status, body.message);
    return body;
}

const ids = body => body.data.map(item => item.id);

async function expectFallback(text, reason) {
    const body = await search(text);
    assert.equal(body.meta.search.ai_used, false);
    assert.equal(body.meta.search.fallback_reason, reason);
    assert.deepEqual(ids(body), [1]);
}

test("an English request becomes validated database filters", async () => {
    mockGemini = answer({
        city: "Dubai", property_type: "villa", listing_type: "sale", currency: "USD",
        max_price: 140000, min_bedrooms: 3, amenities: ["parking"], keywords: null
    });
    const body = await search("3 bedroom villa in Dubai with parking under 140000 dollars");

    assert.deepEqual(ids(body), [2]);
    assert.equal(body.meta.search.ai_used, true);
    assert.equal(body.meta.search.filters.max_price, "140000");
    assert.equal(body.meta.search.filters.q, undefined);

    // The returned filters work in the normal search too
    const normal = await fetch(testServer.url + "/properties?" + new URLSearchParams(body.meta.search.filters));
    assert.deepEqual(ids(await normal.json()), [2]);
});

test("an Arabic request is sent as text and returns only real listings", async () => {
    mockGemini = answer({ city: "Sidon", listing_type: "rent", rent_period: "monthly" });
    const text = "شقة للإيجار الشهري في صيدا";
    assert.deepEqual(ids(await search(text)), [3]);

    const [{ url, options }] = aiCalls;
    const request = JSON.parse(options.body);
    assert.equal(request.contents[0].parts[0].text, text);
    assert.match(request.systemInstruction.parts[0].text, /Beirut/);
    assert.equal(options.headers["x-goog-api-key"], TEST_KEY);
    assert.ok(!url.includes(TEST_KEY));
});

test("hidden listings stay hidden and a search without matches is empty", async () => {
    mockGemini = answer({ keywords: "Hidden" });
    assert.deepEqual(ids(await search("show hidden listings")), []);
});

test("filters chosen by the user are stronger than the AI", async () => {
    mockGemini = answer({ listing_type: "sale", property_type: "apartment" });
    assert.deepEqual(ids(await search("an apartment", "&listing_type=rent&sort=oldest&limit=1")), [3]);
});

test("changing the page reuses the saved AI answer", async () => {
    mockGemini = answer({ country: "LB" });
    assert.deepEqual(ids(await search("homes somewhere in lebanon", "&limit=2")), [5, 4]);
    assert.deepEqual(ids(await search("homes somewhere in lebanon", "&limit=2&page=2")), [3, 1]);
    assert.equal(aiCalls.length, 1);
});

test("without a key or model the search uses keywords", async () => {
    delete process.env.GEMINI_API_KEY;
    await expectFallback("harbour terrace", "provider_not_configured");
    process.env.GEMINI_API_KEY = TEST_KEY;
    delete process.env.GEMINI_MODEL;
    await expectFallback("harbour terrace", "provider_not_configured");
    assert.equal(aiCalls.length, 0);
});

// Call the service directly here, so the request limit does not affect these cases
test("every AI failure falls back to keywords", async () => {
    const { smartSearch } = require("../src/services/smartSearch.service.ts");
    const { smartSearchSchema } = require("../src/validators/discovery.validator.ts");
    const timeout = () => { throw new DOMException("Too slow", "TimeoutError"); };

    const failures = [
        ["timeout", timeout],
        ["timeout", () => ({ status: 200, ok: true, json: async () => timeout() })],
        ["rate_limited", () => new Response("", { status: 429 })],
        ["provider_error", () => new Response("", { status: 500 })],
        ["provider_error", () => new Response("", { status: 403 })],
        ["provider_error", () => { throw new TypeError("fetch failed"); }],
        ["invalid_response", () => new Response("<html>")],
        ["invalid_response", () => Response.json({ promptFeedback: { blockReason: "SAFETY" } })],
        ["invalid_response", () => reply('{"city":', "MAX_TOKENS")],
        ["invalid_response", () => reply("Here are some villas!")],
        ["invalid_response", answer([])],
        ["invalid_response", answer({})],
        ["invalid_response", answer({ city: "Atlantis" })],
        ["invalid_response", answer({ owner_id: 1 })],
        ["invalid_response", answer({ status: "draft" })],
        ["invalid_response", answer({ max_price: 500 })],
        ["invalid_response", answer({ min_bedrooms: 4, max_bedrooms: 2 })],
        ["invalid_response", answer({ max_price: "1 OR 1=1" })]
    ];

    const query = { q: "harbour terrace" };
    for (const [reason, mock] of failures) {
        mockGemini = mock;
        const result = await smartSearch(smartSearchSchema.parse(query), query, false);
        assert.deepEqual(result.search, { mode: "keyword", ai_used: false, fallback_reason: reason });
        assert.deepEqual(result.items.map(item => item.id), [1]);
    }
    assert.equal(aiCalls.length, failures.length);
});

test("over the AI limit, search continues with keywords", async () => {
    mockGemini = () => new Response("", { status: 500 });
    let body;
    for (let i = 0; i < 12; i++) body = await search("harbour terrace");
    assert.equal(body.meta.search.fallback_reason, "rate_limited");
    assert.deepEqual(ids(body), [1]);
    assert.ok(aiCalls.length < 12);
});
