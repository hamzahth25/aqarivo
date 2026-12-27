import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import jwt from "jsonwebtoken";
import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Pin the test database and a webhook secret BEFORE anything that reads the environment is loaded.
process.env.POSTGRES_DB = "aqarivo_test";
const WEBHOOK_SECRET = `whsec_${"t".repeat(32)}`;
process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;

const { pool } = await import("../src/config/database");
const { env } = await import("../src/config/env");
const { default: app } = await import("../src/app");
const payments = await import("../src/services/payments-service");

const dbReady = await pool
    .query("SELECT 1 FROM payments LIMIT 1")
    .then(() => true)
    .catch(() => false);

/** Stripe test-mode checkout, webhook and payment history (AQR-61). Stripe itself is replaced by a fake. */
describe.skipIf(!dbReady)("payments API (database)", () => {
    const tag = `pay${Date.now()}`;
    const userIds: number[] = [];
    const planIds: number[] = [];
    const sent: any[] = [];
    let failNextSession = false;
    let sessionCounter = 0;
    let server: Server;
    let base: string;
    let paidPlan: { id: number; cents: number };

    async function makeUser(role: "owner" | "customer" | "admin", name: string) {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, 'not-a-real-hash', $3) RETURNING id`,
            [`${tag} ${name}`, `${tag}-${name}@test.local`, role]
        );
        userIds.push(rows[0].id);
        return { id: rows[0].id, token: jwt.sign({ sub: String(rows[0].id) }, env.JWT_SECRET, { algorithm: "HS256" }) };
    }

    async function makePlan(code: string, price: number, active = true) {
        const { rows } = await pool.query<{ id: number }>(
            `INSERT INTO subscription_plans (code, name_en, name_ar, price, duration_days, listing_limit, featured_limit, is_active)
             VALUES ($1, $2, 'خطة', $3, 30, 12, 4, $4) RETURNING id`,
            [`${tag}-${code}`, `${tag} ${code}`, price, active]
        );
        planIds.push(rows[0].id);
        return rows[0].id;
    }

    async function call(method: string, path: string, token?: string, body?: unknown) {
        const response = await fetch(`${base}/api/v1${path}`, {
            method,
            headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        return { status: response.status, body: (await response.json()) as any };
    }

    const checkout = (token: string | undefined, planId: number, extra: object = {}) =>
        call("POST", "/subscriptions/checkout", token, { planId, ...extra });

    /** What Stripe would send for a finished checkout. */
    function sessionEvent(type: string, sessionId: string, over: Record<string, unknown> = {}) {
        return {
            id: `evt_${Math.random().toString(36).slice(2)}`, object: "event", type,
            data: { object: { id: sessionId, object: "checkout.session", payment_status: "paid", amount_total: paidPlan.cents, currency: "usd", payment_intent: `pi_${sessionId}`, client_reference_id: null, ...over } },
        };
    }

    async function sendWebhook(event: object, options: { secret?: string; header?: string | null; tamper?: boolean } = {}) {
        const payload = JSON.stringify(event);
        const header = options.header === undefined
            ? Stripe.webhooks.generateTestHeaderString({ payload, secret: options.secret ?? WEBHOOK_SECRET })
            : options.header;
        const response = await fetch(`${base}/api/v1/payments/webhook`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(header ? { "Stripe-Signature": header } : {}) },
            body: options.tamper ? payload.replace("paid", "unpaid") : payload,
        });
        return { status: response.status, body: (await response.json()) as any };
    }

    /** An owner who has started a checkout; returns what the webhook needs. */
    async function startCheckout(name: string) {
        const owner = await makeUser("owner", name);
        const result = await checkout(owner.token, paidPlan.id);
        expect(result.status).toBe(201);
        const payment = (await pool.query("SELECT id, checkout_session_id, subscription_id FROM payments WHERE subscription_id IN (SELECT id FROM subscriptions WHERE owner_id = $1)", [owner.id])).rows[0];
        return { owner, sessionId: payment.checkout_session_id as string, paymentId: payment.id as number, subscriptionId: payment.subscription_id as number };
    }

    const subscriptionOf = async (id: number) => (await pool.query("SELECT * FROM subscriptions WHERE id = $1", [id])).rows[0];
    const paymentOf = async (id: number) => (await pool.query("SELECT * FROM payments WHERE id = $1", [id])).rows[0];

    beforeAll(async () => {
        server = app.listen(0);
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        payments.setStripeClient({
            checkout: {
                sessions: {
                    async create(params) {
                        if (failNextSession) { failNextSession = false; throw new Error("stripe is down"); }
                        sent.push(params);
                        const id = `cs_test_${tag}_${++sessionCounter}`;
                        return { id, url: `https://checkout.stripe.test/${id}` };
                    },
                },
            },
        });
        paidPlan = { id: await makePlan("gold", 25.5), cents: 2550 };
    });

    afterAll(async () => {
        payments.setStripeClient(null);
        const mine = "SELECT id FROM subscriptions WHERE owner_id = ANY($1)";
        await pool.query(`DELETE FROM payments WHERE subscription_id IN (${mine})`, [userIds]);
        await pool.query("DELETE FROM notifications WHERE user_id = ANY($1)", [userIds]);
        await pool.query("DELETE FROM subscriptions WHERE owner_id = ANY($1)", [userIds]);
        await pool.query("DELETE FROM subscription_plans WHERE id = ANY($1)", [planIds]);
        await pool.query("DELETE FROM users WHERE id = ANY($1)", [userIds]);
        await new Promise((resolve) => server.close(resolve));
        await pool.end();
    });

    describe("starting a checkout", () => {
        it("needs a signed-in owner", async () => {
            expect((await checkout(undefined, paidPlan.id)).status).toBe(401);
            expect((await checkout((await makeUser("customer", "cust")).token, paidPlan.id)).status).toBe(403);
            expect((await checkout((await makeUser("admin", "adm")).token, paidPlan.id)).status).toBe(403);
        });

        it("sets the amount from the plan and saves a pending subscription and payment", async () => {
            const owner = await makeUser("owner", "buyer");
            const before = sent.length;
            const result = await checkout(owner.token, paidPlan.id);
            expect(result.status).toBe(201);
            expect(result.body.data.url).toMatch(/^https:\/\/checkout\.stripe\.test\//);

            const params = sent[before];
            expect(params.line_items[0].price_data).toMatchObject({ currency: "usd", unit_amount: 2550 });
            expect(params.mode).toBe("payment");
            expect(params.metadata.owner_id).toBe(String(owner.id));

            const sub = (await pool.query("SELECT * FROM subscriptions WHERE owner_id = $1", [owner.id])).rows[0];
            expect(sub).toMatchObject({ status: "pending", listing_limit: 12, featured_limit: 4, duration_days: 30, starts_at: null });
            expect(Number(sub.price)).toBe(25.5);
            const pay = (await pool.query("SELECT * FROM payments WHERE subscription_id = $1", [sub.id])).rows[0];
            expect(pay).toMatchObject({ status: "pending", provider: "stripe_test", currency: "USD" });
            expect(Number(pay.amount)).toBe(25.5);
        });

        it("refuses an amount, price or any extra field from the browser", async () => {
            const owner = await makeUser("owner", "cheat");
            for (const extra of [{ amount: 1 }, { price: 0.01 }, { unit_amount: 100 }]) {
                expect((await checkout(owner.token, paidPlan.id, extra)).status).toBe(400);
            }
            const count = await pool.query("SELECT count(*)::int AS n FROM subscriptions WHERE owner_id = $1", [owner.id]);
            expect(count.rows[0].n).toBe(0);
        });

        it("rejects bad, unknown, inactive, free and too cheap plans", async () => {
            const owner = await makeUser("owner", "plans");
            expect((await call("POST", "/subscriptions/checkout", owner.token, { planId: "x" })).status).toBe(400);
            expect((await call("POST", "/subscriptions/checkout", owner.token, {})).status).toBe(400);
            expect((await checkout(owner.token, 2147483647)).status).toBe(404);
            expect((await checkout(owner.token, await makePlan("off", 30, false))).status).toBe(404);
            const free = await pool.query("SELECT id FROM subscription_plans WHERE code = 'free'");
            const freeResult = await checkout(owner.token, free.rows[0].id);
            expect(freeResult.status).toBe(400);
            expect(freeResult.body.code).toBe("FREE_PLAN");
            const cheap = await checkout(owner.token, await makePlan("cheap", 0.2));
            expect(cheap.body.code).toBe("PRICE_TOO_LOW");
        });

        it("cancels the pending subscription and answers 502 when Stripe fails", async () => {
            const owner = await makeUser("owner", "stripe-down");
            failNextSession = true;
            const result = await checkout(owner.token, paidPlan.id);
            expect(result.status).toBe(502);
            expect(result.body.code).toBe("PAYMENT_PROVIDER_ERROR");
            const sub = (await pool.query("SELECT status FROM subscriptions WHERE owner_id = $1", [owner.id])).rows[0];
            expect(sub.status).toBe("cancelled");
            expect((await pool.query("SELECT 1 FROM payments WHERE subscription_id IN (SELECT id FROM subscriptions WHERE owner_id = $1)", [owner.id])).rowCount).toBe(0);
        });
    });

    describe("webhook signature", () => {
        it("rejects a missing signature", async () => {
            const { sessionId } = await startCheckout("sig-none");
            const result = await sendWebhook(sessionEvent("checkout.session.completed", sessionId), { header: null });
            expect(result.status).toBe(400);
            expect(result.body.code).toBe("INVALID_SIGNATURE");
        });

        it("rejects a signature made with the wrong secret", async () => {
            const { sessionId, subscriptionId } = await startCheckout("sig-wrong");
            const result = await sendWebhook(sessionEvent("checkout.session.completed", sessionId), { secret: `whsec_${"x".repeat(32)}` });
            expect(result.status).toBe(400);
            expect((await subscriptionOf(subscriptionId)).status).toBe("pending");
        });

        it("rejects a body changed after signing", async () => {
            const { sessionId, subscriptionId } = await startCheckout("sig-tamper");
            const result = await sendWebhook(sessionEvent("checkout.session.completed", sessionId, { payment_status: "unpaid" }), { tamper: true });
            expect(result.status).toBe(400);
            expect((await subscriptionOf(subscriptionId)).status).toBe("pending");
        });

        it("rejects an old timestamp (replay of a captured request)", async () => {
            const { sessionId } = await startCheckout("sig-old");
            const payload = JSON.stringify(sessionEvent("checkout.session.completed", sessionId));
            const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET, timestamp: Math.floor(Date.now() / 1000) - 3600 });
            expect((await sendWebhook(JSON.parse(payload), { header })).status).toBe(400);
        });

        it("needs no sign-in or CSRF token, only the signature", async () => {
            const { sessionId } = await startCheckout("sig-ok");
            expect((await sendWebhook(sessionEvent("checkout.session.completed", sessionId))).status).toBe(200);
        });
    });

    describe("a test payment", () => {
        it("activates the subscription and records the payment", async () => {
            const { owner, sessionId, paymentId, subscriptionId } = await startCheckout("pays");
            const result = await sendWebhook(sessionEvent("checkout.session.completed", sessionId));
            expect(result.status).toBe(200);

            const sub = await subscriptionOf(subscriptionId);
            expect(sub.status).toBe("active");
            const days = (new Date(sub.ends_at).getTime() - new Date(sub.starts_at).getTime()) / 86_400_000;
            expect(days).toBeCloseTo(30, 3);
            const pay = await paymentOf(paymentId);
            expect(pay).toMatchObject({ status: "paid", payment_intent_id: `pi_${sessionId}` });
            expect(pay.paid_at).not.toBeNull();

            const me = await call("GET", "/subscriptions/me", owner.token);
            expect(me.body.data).toMatchObject({ subscription_id: subscriptionId, limits: { listings: 12, featured: 4 } });
            const note = await pool.query("SELECT type FROM notifications WHERE user_id = $1", [owner.id]);
            expect(note.rows.map((r) => r.type)).toEqual(["subscription"]);
        });

        it("is safe when Stripe sends the same event again, at once or later", async () => {
            const { owner, sessionId, paymentId, subscriptionId } = await startCheckout("repeat");
            const event = sessionEvent("checkout.session.completed", sessionId);
            const results = await Promise.all([1, 2, 3, 4].map(() => sendWebhook(event)));
            expect(results.every((r) => r.status === 200)).toBe(true);
            expect((await sendWebhook(event)).status).toBe(200);

            expect((await subscriptionOf(subscriptionId)).status).toBe("active");
            expect((await paymentOf(paymentId)).status).toBe("paid");
            const active = await pool.query("SELECT count(*)::int AS n FROM subscriptions WHERE owner_id = $1 AND status = 'active'", [owner.id]);
            expect(active.rows[0].n).toBe(1);
            const notes = await pool.query("SELECT count(*)::int AS n FROM notifications WHERE user_id = $1", [owner.id]);
            expect(notes.rows[0].n).toBe(1);
        });

        it("ends the owner's previous plan when a new one is paid", async () => {
            const first = await startCheckout("upgrade");
            await sendWebhook(sessionEvent("checkout.session.completed", first.sessionId));
            const second = await checkout(first.owner.token, paidPlan.id);
            expect(second.status).toBe(201);
            const next = (await pool.query("SELECT p.checkout_session_id, p.subscription_id FROM payments p WHERE p.status = 'pending' AND p.subscription_id IN (SELECT id FROM subscriptions WHERE owner_id = $1)", [first.owner.id])).rows[0];
            await sendWebhook(sessionEvent("checkout.session.completed", next.checkout_session_id));

            expect((await subscriptionOf(first.subscriptionId)).status).toBe("expired");
            expect((await subscriptionOf(next.subscription_id)).status).toBe("active");
        });

        it("does not activate when the amount or currency differs from what we asked", async () => {
            const wrongAmount = await startCheckout("amount");
            await sendWebhook(sessionEvent("checkout.session.completed", wrongAmount.sessionId, { amount_total: 100 }));
            expect((await subscriptionOf(wrongAmount.subscriptionId)).status).toBe("cancelled");
            expect((await paymentOf(wrongAmount.paymentId)).status).toBe("failed");

            const wrongCurrency = await startCheckout("currency");
            await sendWebhook(sessionEvent("checkout.session.completed", wrongCurrency.sessionId, { currency: "eur" }));
            expect((await subscriptionOf(wrongCurrency.subscriptionId)).status).toBe("cancelled");
        });

        it("does not activate a session that is not paid", async () => {
            const { sessionId, subscriptionId } = await startCheckout("unpaid");
            await sendWebhook(sessionEvent("checkout.session.completed", sessionId, { payment_status: "unpaid" }));
            expect((await subscriptionOf(subscriptionId)).status).toBe("pending");
        });

        it("activates after a delayed payment succeeds", async () => {
            const { sessionId, subscriptionId } = await startCheckout("async-ok");
            await sendWebhook(sessionEvent("checkout.session.completed", sessionId, { payment_status: "unpaid" }));
            await sendWebhook(sessionEvent("checkout.session.async_payment_succeeded", sessionId));
            expect((await subscriptionOf(subscriptionId)).status).toBe("active");
        });

        it("rebuilds a missing payment row from the subscription id on the session", async () => {
            const owner = await makeUser("owner", "lost-row");
            const sub = await pool.query<{ id: number }>(
                `INSERT INTO subscriptions (owner_id, plan_id, price, currency, duration_days, listing_limit, featured_limit, status)
                 VALUES ($1, $2, 25.50, 'USD', 30, 12, 4, 'pending') RETURNING id`, [owner.id, paidPlan.id]
            );
            const sessionId = `cs_test_${tag}_lost`;
            const result = await sendWebhook(sessionEvent("checkout.session.completed", sessionId, { client_reference_id: String(sub.rows[0].id) }));
            expect(result.status).toBe(200);
            expect((await subscriptionOf(sub.rows[0].id)).status).toBe("active");
        });

        it("acknowledges sessions it does not know and events it does not use", async () => {
            expect((await sendWebhook(sessionEvent("checkout.session.completed", "cs_test_unknown"))).status).toBe(200);
            expect((await sendWebhook({ id: "evt_x", object: "event", type: "customer.created", data: { object: {} } })).status).toBe(200);
        });
    });

    describe("a failed payment", () => {
        it("cancels the pending subscription when the session expires", async () => {
            const { owner, sessionId, paymentId, subscriptionId } = await startCheckout("expired");
            await sendWebhook(sessionEvent("checkout.session.expired", sessionId, { payment_status: "unpaid" }));
            expect((await paymentOf(paymentId)).status).toBe("failed");
            expect((await subscriptionOf(subscriptionId)).status).toBe("cancelled");
            const me = await call("GET", "/subscriptions/me", owner.token);
            expect(me.body.data.plan.code).toBe("free");
        });

        it("marks the payment failed when a delayed payment fails", async () => {
            const { sessionId, paymentId } = await startCheckout("async-fail");
            await sendWebhook(sessionEvent("checkout.session.async_payment_failed", sessionId, { payment_status: "unpaid" }));
            expect((await paymentOf(paymentId)).status).toBe("failed");
        });

        it("never undoes a payment that already succeeded", async () => {
            const { sessionId, paymentId, subscriptionId } = await startCheckout("late-expire");
            await sendWebhook(sessionEvent("checkout.session.completed", sessionId));
            await sendWebhook(sessionEvent("checkout.session.expired", sessionId, { payment_status: "unpaid" }));
            expect((await paymentOf(paymentId)).status).toBe("paid");
            expect((await subscriptionOf(subscriptionId)).status).toBe("active");
        });
    });

    describe("payment history", () => {
        it("needs an owner account", async () => {
            expect((await call("GET", "/payments")).status).toBe(401);
            expect((await call("GET", "/payments", (await makeUser("customer", "h-cust")).token)).status).toBe(403);
        });

        it("shows only the signed-in owner's payments, newest first, with no card data", async () => {
            const { owner, sessionId } = await startCheckout("history");
            await sendWebhook(sessionEvent("checkout.session.completed", sessionId));
            await checkout(owner.token, paidPlan.id);
            const other = await startCheckout("history-other");

            const result = await call("GET", "/payments", owner.token);
            expect(result.status).toBe(200);
            expect(result.body.data).toHaveLength(2);
            expect(result.body.data.map((p: any) => p.status)).toEqual(["pending", "paid"]);
            expect(result.body.data[1]).toMatchObject({ amount: 25.5, currency: "USD", reference: `pi_${sessionId}`, plan_name: `${tag} gold` });
            expect(result.body.meta).toMatchObject({ page: 1, total: 2, total_pages: 1 });
            expect(JSON.stringify(result.body)).not.toContain(other.sessionId);
            expect(Object.keys(result.body.data[0]).sort()).toEqual(["amount", "created_at", "currency", "id", "paid_at", "plan_code", "plan_name", "reference", "status"]);
        });

        it("pages the results and validates the query", async () => {
            const { owner } = await startCheckout("paging");
            await checkout(owner.token, paidPlan.id);
            await checkout(owner.token, paidPlan.id);
            const page = await call("GET", "/payments?limit=2&page=2", owner.token);
            expect(page.body.data).toHaveLength(1);
            expect(page.body.meta).toMatchObject({ page: 2, limit: 2, total: 3, total_pages: 2 });
            expect((await call("GET", "/payments?limit=0", owner.token)).status).toBe(400);
        });
    });
});
