// Read-only checks against a running deployment (AQR-67). Creates and changes nothing.
// Usage: node backend/scripts/smoke-test.mjs https://your-app.onrender.com
const base = (process.argv[2] ?? "").replace(/\/+$/, "");
if (!base) {
    console.error("Give the address of the site: node backend/scripts/smoke-test.mjs https://...");
    process.exit(2);
}

let failed = 0;
async function check(name, path, test, init) {
    try {
        const response = await fetch(base + path, { ...init, signal: AbortSignal.timeout(90_000) });
        const text = await response.text();
        const ok = test(response, text);
        if (!ok) failed++;
        console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : ` (status ${response.status})`}`);
        return { response, text };
    } catch (error) {
        failed++;
        console.log(`FAIL  ${name} (${error.message})`);
        return null;
    }
}

const json = (text) => { try { return JSON.parse(text); } catch { return {}; } };
const page = (response, text) => response.status === 200 && text.includes('id="root"');

const local = /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(base);
if (!base.startsWith("https://") && !local) { failed++; console.log("FAIL  the address is not HTTPS"); }

await check("API and database are up", "/api/v1/health", (r, t) => r.status === 200 && json(t).data?.database === "connected");
await check("home page loads", "/", page);
await check("a page address loads directly", "/admin/analytics", page);
await check("security headers", "/", (r) => !!r.headers.get("content-security-policy") && !!r.headers.get("strict-transport-security") && !r.headers.get("x-powered-by"));
await check("app manifest", "/manifest.webmanifest", (r, t) => json(t).short_name === "AQARIVO");
await check("service worker is not cached", "/service-worker.js", (r) => r.status === 200 && r.headers.get("cache-control") === "no-cache");
await check("unknown API address is a JSON 404", "/api/v1/nothing-here", (r, t) => r.status === 404 && json(t).success === false);
await check("reference data is seeded", "/api/v1/countries", (r, t) => json(t).data?.length > 0);
await check("subscription plans are seeded", "/api/v1/subscription-plans", (r, t) => json(t).data?.some((p) => p.code === "premium"));
await check("featured listings answer", "/api/v1/featured-properties", (r) => r.status === 200);
for (const path of ["/api/v1/admin/users", "/api/v1/admin/analytics", "/api/v1/payments", "/api/v1/owner/analytics"]) {
    await check(`${path} needs a sign-in`, path, (r) => r.status === 401);
}

// An unsigned webhook call is harmless: it tells whether Stripe is configured.
const stripe = await check("Stripe webhook refuses unsigned calls", "/api/v1/payments/webhook",
    (r) => r.status === 400 || r.status === 503, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });

console.log("\nIntegrations:");
console.log(`  Stripe (test mode): ${stripe?.response.status === 400 ? "configured" : "NOT CONFIGURED, checkout is unavailable"}`);
console.log("  Uploaded files: kept on the server's disk; a free host erases them on restart");
console.log("  Email, maps and AI search: not checked by this script");
console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
