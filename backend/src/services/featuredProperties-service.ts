/** Featured (promoted) listings, within the owner's plan quota (AQR-62). */
import { pool } from "../config/database";
import { AppError } from "../utils/apiResponse";
import { MAX_FEATURED_DAYS } from "../validators/featuredProperties-validator";
import { assertFeaturedQuota, getEntitlement, getUsage, lockOwner } from "./subscriptions-service";

const DAY_MS = 86_400_000;

/**
 * Promotions the public can see right now. A listing counts only while ALL of these hold:
 * the promotion has not ended, the listing is approved and available, its owner is active, and the owner
 * still has a paid plan that includes featured placements.
 */
export async function listPublic(limit: number) {
    const { rows } = await pool.query(
        `SELECT p.id, p.title, p.price::float8 AS price, p.currency, p.listing_type, p.rent_period,
                p.area_sqm::float8 AS area_sqm, p.bedrooms, p.bathrooms,
                c.name_en AS city_en, c.name_ar AS city_ar, co.name_en AS country_en, co.name_ar AS country_ar,
                pt.slug AS property_type, pt.name_en AS property_type_en, pt.name_ar AS property_type_ar,
                (p.verified_at IS NOT NULL) AS verified, p.featured_until,
                (SELECT i.image_url FROM property_images i WHERE i.property_id = p.id AND i.is_cover LIMIT 1) AS cover_url
           FROM properties p
           JOIN users u ON u.id = p.owner_id
           JOIN cities c ON c.id = p.city_id
           JOIN countries co ON co.id = c.country_id
           JOIN property_types pt ON pt.id = p.property_type_id
          WHERE p.status = 'approved' AND p.availability = 'available'
            AND p.featured_until > now() AND u.status = 'active'
            AND EXISTS (SELECT 1 FROM subscriptions s
                         WHERE s.owner_id = p.owner_id AND s.status = 'active' AND s.ends_at > now() AND s.featured_limit > 0)
          ORDER BY p.featured_until DESC, p.id DESC
          LIMIT $1`,
        [limit]
    );
    return rows;
}

/** The owner's approved listings with their promotion state, and what is left of the quota. */
export async function listMine(ownerId: number) {
    const [entitlement, usage] = await Promise.all([getEntitlement(ownerId), getUsage(ownerId)]);
    const { rows } = await pool.query(
        `SELECT p.id, p.title, p.price::float8 AS price, p.currency, p.availability, p.featured_until,
                COALESCE(p.featured_until > now(), false) AS is_featured, c.name_en AS city_en
           FROM properties p JOIN cities c ON c.id = p.city_id
          WHERE p.owner_id = $1 AND p.status = 'approved'
          ORDER BY COALESCE(p.featured_until > now(), false) DESC, p.created_at DESC, p.id DESC
          LIMIT 200`,
        [ownerId]
    );
    // How long a new promotion may run: capped by the rule and by the subscription's end.
    const daysLeft = entitlement.endsAt ? Math.floor((entitlement.endsAt.getTime() - Date.now()) / DAY_MS) : MAX_FEATURED_DAYS;
    const maxDays = entitlement.featuredLimit > 0 ? Math.max(0, Math.min(MAX_FEATURED_DAYS, daysLeft)) : 0;
    return {
        quota: {
            plan: { code: entitlement.planCode, name: entitlement.planName },
            limit: entitlement.featuredLimit,
            used: usage.featured,
            remaining: Math.max(0, entitlement.featuredLimit - usage.featured),
            ends_at: entitlement.endsAt,
            max_days: maxDays,
        },
        listings: rows,
    };
}

/**
 * Promotes one of the owner's listings for `days` days.
 * Lock order is owner row, then property row, the same as listing submission, so the two cannot deadlock.
 */
export async function feature(ownerId: number, propertyId: number, days: number) {
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        await lockOwner(db, ownerId);
        const found = await db.query<{ owner_id: number; status: string; availability: string; is_featured: boolean }>(
            `SELECT owner_id, status, availability, COALESCE(featured_until > now(), false) AS is_featured FROM properties WHERE id = $1 FOR UPDATE`,
            [propertyId]
        );
        const property = found.rows[0];
        // Someone else's listing looks the same as a missing one.
        if (!property || property.owner_id !== ownerId) throw new AppError(404, "Property not found", "NOT_FOUND");
        if (property.status !== "approved") {
            throw new AppError(400, "Only approved listings can be featured", "NOT_ELIGIBLE");
        }
        if (property.availability !== "available") {
            throw new AppError(400, "A sold or rented listing cannot be featured", "NOT_ELIGIBLE");
        }
        if (property.is_featured) throw new AppError(409, "This listing is already featured", "ALREADY_FEATURED");

        const until = new Date(Date.now() + days * DAY_MS);
        await assertFeaturedQuota(db, ownerId, until);
        const { rows } = await db.query(
            `UPDATE properties SET featured_until = $2 WHERE id = $1 RETURNING id, featured_until`,
            [propertyId, until]
        );
        await db.query("COMMIT");
        return rows[0];
    } catch (error) {
        await db.query("ROLLBACK").catch(() => undefined);
        throw error;
    } finally {
        db.release();
    }
}

/** Ends a promotion early. Frees the quota slot straight away. */
export async function unfeature(ownerId: number, propertyId: number) {
    const { rowCount } = await pool.query(
        `UPDATE properties SET featured_until = NULL WHERE id = $1 AND owner_id = $2`, [propertyId, ownerId]
    );
    if (!rowCount) throw new AppError(404, "Property not found", "NOT_FOUND");
}
