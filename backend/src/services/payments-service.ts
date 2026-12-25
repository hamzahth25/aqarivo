/** Stripe test-mode checkout, webhook and payment history (AQR-61). */
import Stripe from "stripe";
import type { PoolClient } from "pg";

import { pool } from "../config/database";
import { env } from "../config/env";
import { AppError } from "../utils/apiResponse";

/** The only part of the Stripe client this module uses; tests replace it. */
export interface CheckoutClient {
    checkout: { sessions: { create(params: Stripe.Checkout.SessionCreateParams): Promise<{ id: string; url: string | null }> } };
}

let client: CheckoutClient | null = null;

export function setStripeClient(replacement: CheckoutClient | null) {
    client = replacement;
}

function getStripe(): CheckoutClient {
    if (client) return client;
    if (!env.STRIPE_SECRET_KEY) {
        throw new AppError(503, "Payments are not configured yet", "PAYMENTS_NOT_CONFIGURED");
    }
    client = new Stripe(env.STRIPE_SECRET_KEY);
    return client;
}

/** Stripe will not take less than 50 cents. */
const MIN_CENTS = 50;
const SESSION_MINUTES = 30;

interface PlanRow {
    id: number; code: string; name_en: string; currency: string; cents: number;
    duration_days: number; listing_limit: number; featured_limit: number;
}

/**
 * Starts a payment for one plan. The amount, limits and length come from the plan row,
 * never from the request. A "pending" subscription is saved first; only a signed webhook activates it.
 */
export async function createCheckout(ownerId: number, planId: number) {
    const { rows } = await pool.query<PlanRow>(
        `SELECT id, code, name_en, currency, round(price * 100)::int AS cents, duration_days, listing_limit, featured_limit
           FROM subscription_plans WHERE id = $1 AND is_active`,
        [planId]
    );
    const plan = rows[0];
    if (!plan) throw new AppError(404, "Plan not found", "NOT_FOUND");
    if (plan.cents === 0) throw new AppError(400, "The free plan needs no payment", "FREE_PLAN");
    if (plan.cents < MIN_CENTS) throw new AppError(400, "This plan costs less than the payment provider allows", "PRICE_TOO_LOW");

    const stripe = getStripe();
    const subscription = await pool.query<{ id: number }>(
        `INSERT INTO subscriptions (owner_id, plan_id, price, currency, duration_days, listing_limit, featured_limit, status)
         VALUES ($1, $2, $3::numeric / 100, $4, $5, $6, $7, 'pending') RETURNING id`,
        [ownerId, plan.id, plan.cents, plan.currency, plan.duration_days, plan.listing_limit, plan.featured_limit]
    );
    const subscriptionId = subscription.rows[0].id;

    let session: { id: string; url: string | null };
    try {
        session = await stripe.checkout.sessions.create({
            mode: "payment",
            client_reference_id: String(subscriptionId),
            metadata: { subscription_id: String(subscriptionId), owner_id: String(ownerId) },
            line_items: [{
                quantity: 1,
                price_data: {
                    currency: plan.currency.toLowerCase(),
                    unit_amount: plan.cents,
                    product_data: { name: `AQARIVO ${plan.name_en} plan (${plan.duration_days} days)` },
                },
            }],
            expires_at: Math.floor(Date.now() / 1000) + SESSION_MINUTES * 60,
            success_url: `${env.FRONTEND_ORIGIN}/owner/subscription?checkout=success`,
            cancel_url: `${env.FRONTEND_ORIGIN}/owner/subscription?checkout=cancelled`,
        });
        if (!session.url) throw new Error("Stripe returned no checkout URL");
    } catch (error) {
        console.error("Stripe checkout failed:", (error as Error).message);
        await pool.query(`UPDATE subscriptions SET status = 'cancelled' WHERE id = $1`, [subscriptionId]);
        throw new AppError(502, "The payment provider is unavailable. Please try again.", "PAYMENT_PROVIDER_ERROR");
    }

    await pool.query(
        `INSERT INTO payments (subscription_id, checkout_session_id, amount, currency) VALUES ($1, $2, $3::numeric / 100, $4)`,
        [subscriptionId, session.id, plan.cents, plan.currency]
    );
    return { url: session.url };
}

/**
 * Checks the Stripe signature on the raw body and applies the event.
 * Repeated events are safe: a payment that is already settled is left alone.
 */
export async function handleWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    const secret = env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new AppError(503, "Payments are not configured yet", "PAYMENTS_NOT_CONFIGURED");
    if (!signature || !Buffer.isBuffer(rawBody)) throw new AppError(400, "Invalid webhook signature", "INVALID_SIGNATURE");

    let event: Stripe.Event;
    try {
        event = Stripe.webhooks.constructEvent(rawBody, signature, secret);
    } catch {
        throw new AppError(400, "Invalid webhook signature", "INVALID_SIGNATURE");
    }

    switch (event.type) {
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded": {
            const session = event.data.object;
            if (session.payment_status === "paid") await settlePayment(session);
            break;
        }
        case "checkout.session.async_payment_failed":
        case "checkout.session.expired":
            await failPayment(event.data.object);
            break;
        default:
            break; // Events we do not use are acknowledged and ignored.
    }
}

interface PaymentRow {
    id: number; subscription_id: number; amount_cents: number; currency: string; status: string;
    owner_id: number; duration_days: number; sub_status: string;
}

/** Finds our payment for a Stripe session and locks it. Falls back to the subscription id we put on the session. */
async function lockPayment(db: PoolClient, session: Stripe.Checkout.Session): Promise<PaymentRow | null> {
    const select = `SELECT p.id, p.subscription_id, round(p.amount * 100)::int AS amount_cents, p.currency, p.status,
                           s.owner_id, s.duration_days, s.status AS sub_status
                      FROM payments p JOIN subscriptions s ON s.id = p.subscription_id`;
    const found = await db.query<PaymentRow>(`${select} WHERE p.checkout_session_id = $1 FOR UPDATE OF p`, [session.id]);
    if (found.rows[0]) return found.rows[0];

    // Our payment row is written after the session is created; if that write was lost, rebuild it.
    const subscriptionId = Number(session.client_reference_id);
    if (!Number.isInteger(subscriptionId)) return null;
    const sub = await db.query(
        `SELECT id, round(price * 100)::int AS cents, currency FROM subscriptions WHERE id = $1 AND status = 'pending'`, [subscriptionId]
    );
    if (!sub.rows[0]) return null;
    await db.query(
        `INSERT INTO payments (subscription_id, checkout_session_id, amount, currency) VALUES ($1, $2, $3::numeric / 100, $4)
         ON CONFLICT (checkout_session_id) DO NOTHING`,
        [subscriptionId, session.id, sub.rows[0].cents, sub.rows[0].currency]
    );
    const again = await db.query<PaymentRow>(`${select} WHERE p.checkout_session_id = $1 FOR UPDATE OF p`, [session.id]);
    return again.rows[0] ?? null;
}

async function inTransaction(work: (db: PoolClient) => Promise<void>) {
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        await work(db);
        await db.query("COMMIT");
    } catch (error) {
        await db.query("ROLLBACK").catch(() => undefined);
        throw error;
    } finally {
        db.release();
    }
}

async function settlePayment(session: Stripe.Checkout.Session) {
    await inTransaction(async (db) => {
        const payment = await lockPayment(db, session);
        if (!payment) return; // Not one of ours.
        if (payment.status === "paid" || payment.status === "refunded") return; // Repeated event.

        // Compare what Stripe charged with what we asked for.
        if (session.amount_total !== payment.amount_cents || session.currency?.toUpperCase() !== payment.currency.trim().toUpperCase()) {
            console.error(`Stripe amount mismatch for session ${session.id}: ${session.amount_total} ${session.currency}`);
            await db.query(`UPDATE payments SET status = 'failed', updated_at = now() WHERE id = $1`, [payment.id]);
            await db.query(`UPDATE subscriptions SET status = 'cancelled' WHERE id = $1 AND status = 'pending'`, [payment.subscription_id]);
            return;
        }
        if (payment.sub_status !== "pending") {
            console.error(`Paid session ${session.id} for a ${payment.sub_status} subscription; needs a manual look`);
            return;
        }

        // One active plan per owner: the old one ends now, then the new one starts. The owner row is
        // locked so two payments for the same owner take turns.
        await db.query("SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE", [payment.owner_id]);
        await db.query(
            `UPDATE subscriptions SET status = 'expired', ends_at = LEAST(ends_at, now())
              WHERE owner_id = $1 AND status = 'active' AND id <> $2`,
            [payment.owner_id, payment.subscription_id]
        );
        await db.query(
            `UPDATE subscriptions SET status = 'active', starts_at = now(), ends_at = now() + make_interval(days => $2::int) WHERE id = $1`,
            [payment.subscription_id, payment.duration_days]
        );
        const intent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
        await db.query(
            `UPDATE payments SET status = 'paid', paid_at = now(), updated_at = now(), payment_intent_id = $2 WHERE id = $1`,
            [payment.id, intent]
        );
        await db.query(
            `INSERT INTO notifications (user_id, type, title, body, payload) VALUES ($1, 'subscription', $2, $3, $4)`,
            [payment.owner_id, "Subscription activated", "Your payment was received and your plan is now active.",
                JSON.stringify({ subscription_id: payment.subscription_id, payment_id: payment.id })]
        );
    });
}

async function failPayment(session: Stripe.Checkout.Session) {
    await inTransaction(async (db) => {
        const payment = await lockPayment(db, session);
        if (!payment || payment.status !== "pending") return; // Unknown, or already settled: never undo a payment.
        await db.query(`UPDATE payments SET status = 'failed', updated_at = now() WHERE id = $1`, [payment.id]);
        await db.query(`UPDATE subscriptions SET status = 'cancelled' WHERE id = $1 AND status = 'pending'`, [payment.subscription_id]);
    });
}

/** The signed-in user's own payments, newest first. No card data exists in our database. */
export async function listPayments(userId: number, page: number, limit: number) {
    const { rows } = await pool.query(
        `SELECT p.id, p.amount::float8 AS amount, p.currency, p.status, p.paid_at, p.created_at,
                COALESCE(p.payment_intent_id, p.checkout_session_id) AS reference,
                pl.code AS plan_code, pl.name_en AS plan_name
           FROM payments p
           JOIN subscriptions s ON s.id = p.subscription_id
           JOIN subscription_plans pl ON pl.id = s.plan_id
          WHERE s.owner_id = $1
          ORDER BY p.created_at DESC, p.id DESC
          LIMIT $2 OFFSET $3`,
        [userId, limit, (page - 1) * limit]
    );
    const total = await pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM payments p JOIN subscriptions s ON s.id = p.subscription_id WHERE s.owner_id = $1`, [userId]
    );
    return { rows, total: total.rows[0].n };
}

/** Every payment, for admins: who paid, for which plan, and how it ended. Still no card data. */
export async function listAllPayments(page: number, limit: number, status?: string) {
    const { rows } = await pool.query(
        `SELECT p.id, p.amount::float8 AS amount, p.currency, p.status, p.paid_at, p.created_at,
                COALESCE(p.payment_intent_id, p.checkout_session_id) AS reference,
                pl.code AS plan_code, pl.name_en AS plan_name, u.id AS owner_id, u.full_name AS owner_name, u.email AS owner_email
           FROM payments p
           JOIN subscriptions s ON s.id = p.subscription_id
           JOIN subscription_plans pl ON pl.id = s.plan_id
           JOIN users u ON u.id = s.owner_id
          WHERE ($3::text IS NULL OR p.status = $3)
          ORDER BY p.created_at DESC, p.id DESC
          LIMIT $1 OFFSET $2`,
        [limit, (page - 1) * limit, status ?? null]
    );
    const total = await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM payments WHERE ($1::text IS NULL OR status = $1)`, [status ?? null]);
    return { rows, total: total.rows[0].n };
}
