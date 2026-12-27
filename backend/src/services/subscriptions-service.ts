/**
 * What an owner's plan allows, and enforcement of the limits (AQR-57).
 *
 * Other modules call assertListingQuota / assertFeaturedQuota inside their own transaction
 * when a listing is submitted or promoted, so the check and the change commit together.
 */
import type { PoolClient } from "pg";

import { pool } from "../config/database";
import { AppError } from "../utils/apiResponse";
import { FREE_PLAN_CODE } from "./subscriptionPlans-service";

type Db = Pick<PoolClient, "query">;

export interface Entitlement {
    planCode: string;
    planName: string;
    listingLimit: number;
    featuredLimit: number;
    subscriptionId: number | null;
    /** null for the free plan, which never ends. */
    endsAt: Date | null;
}

/** Listings that use up the quota: waiting for review or live. Drafts, rejected and archived do not. */
const COUNTED_STATUSES = ["pending", "approved"];

/**
 * Marks one owner's finished subscriptions as expired, for display. It is not part of the quota checks:
 * those already ignore a subscription whose end date has passed, and updating every owner's rows inside
 * a check would make unrelated owners wait for each other.
 */
export async function expireOwnerSubscriptions(ownerId: number, db: Db = pool) {
    await db.query(`UPDATE subscriptions SET status = 'expired' WHERE owner_id = $1 AND status = 'active' AND ends_at <= now()`, [ownerId]);
}

/** The active paid subscription, or else the free plan. */
export async function getEntitlement(ownerId: number, db: Db = pool): Promise<Entitlement> {
    const paid = await db.query(
        `SELECT s.id, s.listing_limit, s.featured_limit, s.ends_at, p.code, p.name_en
           FROM subscriptions s JOIN subscription_plans p ON p.id = s.plan_id
          WHERE s.owner_id = $1 AND s.status = 'active' AND s.ends_at > now()`,
        [ownerId]
    );
    if (paid.rows[0]) {
        const s = paid.rows[0];
        return {
            planCode: s.code, planName: s.name_en, listingLimit: s.listing_limit,
            featuredLimit: s.featured_limit, subscriptionId: s.id, endsAt: s.ends_at,
        };
    }
    const free = await db.query(
        `SELECT code, name_en, listing_limit, featured_limit FROM subscription_plans WHERE code = $1`, [FREE_PLAN_CODE]
    );
    if (!free.rows[0]) throw new AppError(500, "The free plan is missing", "FREE_PLAN_MISSING");
    const f = free.rows[0];
    return {
        planCode: f.code, planName: f.name_en, listingLimit: f.listing_limit,
        featuredLimit: f.featured_limit, subscriptionId: null, endsAt: null,
    };
}

export async function getUsage(ownerId: number, db: Db = pool) {
    const { rows } = await db.query(
        `SELECT count(*) FILTER (WHERE status = ANY($2))::int AS listings,
                count(*) FILTER (WHERE status = 'approved' AND featured_until > now())::int AS featured
           FROM properties WHERE owner_id = $1`,
        [ownerId, COUNTED_STATUSES]
    );
    return rows[0] as { listings: number; featured: number };
}

/** The owner's plan, limits and how much of them is used. */
export async function getMySubscription(ownerId: number) {
    await expireOwnerSubscriptions(ownerId);
    const [entitlement, usage] = await Promise.all([getEntitlement(ownerId), getUsage(ownerId)]);
    return {
        plan: { code: entitlement.planCode, name: entitlement.planName },
        subscription_id: entitlement.subscriptionId,
        ends_at: entitlement.endsAt,
        limits: { listings: entitlement.listingLimit, featured: entitlement.featuredLimit },
        usage,
        remaining: {
            listings: Math.max(0, entitlement.listingLimit - usage.listings),
            featured: Math.max(0, entitlement.featuredLimit - usage.featured),
        },
    };
}

/**
 * Takes the owner row with FOR NO KEY UPDATE: two requests for the same owner still take turns, but the
 * small key-share lock that a notification insert needs is not blocked (that caused a deadlock with FOR UPDATE).
 */
export async function lockOwner(client: Db, ownerId: number) {
    await client.query("SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE", [ownerId]);
}

/**
 * Throws 403 LISTING_LIMIT_REACHED when the owner has no room for one more counted listing.
 * Call inside a transaction, before moving a listing to "pending" (or creating it as pending).
 * Locking the owner row makes two simultaneous submissions take turns instead of both passing.
 * Lock order everywhere: the owner row first, then the property row.
 */
export async function assertListingQuota(client: Db, ownerId: number) {
    await lockOwner(client, ownerId);
    const [entitlement, usage] = await Promise.all([getEntitlement(ownerId, client), getUsage(ownerId, client)]);
    if (usage.listings >= entitlement.listingLimit) {
        throw new AppError(
            403,
            `Your ${entitlement.planName} plan allows ${entitlement.listingLimit} listings. Upgrade your plan to add more.`,
            "LISTING_LIMIT_REACHED"
        );
    }
}

/**
 * Throws 403 when the owner cannot feature another listing until `until`.
 * The promotion may not outlast the subscription that pays for it.
 */
export async function assertFeaturedQuota(client: Db, ownerId: number, until: Date) {
    await lockOwner(client, ownerId);
    const [entitlement, usage] = await Promise.all([getEntitlement(ownerId, client), getUsage(ownerId, client)]);
    if (entitlement.featuredLimit === 0) {
        throw new AppError(403, `Your ${entitlement.planName} plan does not include featured placements.`, "FEATURED_NOT_INCLUDED");
    }
    if (usage.featured >= entitlement.featuredLimit) {
        throw new AppError(
            403,
            `Your ${entitlement.planName} plan allows ${entitlement.featuredLimit} featured listings.`,
            "FEATURED_LIMIT_REACHED"
        );
    }
    if (entitlement.endsAt && until > entitlement.endsAt) {
        throw new AppError(400, "A promotion cannot last longer than your subscription", "PROMOTION_EXCEEDS_SUBSCRIPTION");
    }
}
