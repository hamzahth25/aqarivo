import type { PoolClient } from "pg";

import { pool } from "../config/database";
import type {
    Availability,
    PropertyInput
} from "../validators/properties.validator";
import { PUBLIC_LISTING } from "./propertyVisibility";

// The owner dashboard shows "recent" views for this many days.
// A fixed number, never user input, so it is safe inside the SQL text.
const VIEW_PERIOD_DAYS = 30;

// Any content change makes the old admin approval invalid
const CLEAR_REVIEW = `
    reviewed_by = NULL,
    reviewed_at = NULL,
    review_note = NULL,
    verified_by = NULL,
    verified_at = NULL,
    featured_until = NULL`;

// The active paid subscription, or the free plan when there is none.
// The paid limit comes from the subscription, which stores the terms at purchase.
const CURRENT_PLAN = `
    SELECT COALESCE(s.listing_limit, plan.listing_limit) AS listing_limit,
           plan.name_en AS plan_name_en,
           plan.name_ar AS plan_name_ar
    FROM subscription_plans plan
    LEFT JOIN subscriptions s
        ON s.plan_id = plan.id
        AND s.owner_id = $1
        AND s.status = 'active'
        AND s.starts_at <= NOW()
        AND s.ends_at > NOW()
    WHERE s.id IS NOT NULL OR plan.code = 'free'
    ORDER BY s.id NULLS LAST
    LIMIT 1`;

// Lock the owner so two requests cannot pass the listing limit together.
// NO KEY still lets an admin add a notification for this owner. A full
// FOR UPDATE lock blocked that and caused a deadlock during moderation.
export const lockOwner = async (
    client: PoolClient,
    ownerId: number
) => {
    const result = await client.query(
        `SELECT id
         FROM users
         WHERE id = $1
           AND role = 'owner'
           AND status = 'active'
         FOR NO KEY UPDATE`,
        [ownerId]
    );

    return result.rowCount === 1;
};

// Retrieve the active subscription limit or free plan limit
export const getListingLimit = async (
    client: PoolClient,
    ownerId: number
) => {
    const result = await client.query<{ listing_limit: number }>(
        CURRENT_PLAN,
        [ownerId]
    );

    return result.rows[0]?.listing_limit ?? null;
};

// Count all non-archived listings
export const countOwnerProperties = async (
    client: PoolClient,
    ownerId: number
) => {
    const result = await client.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM properties
         WHERE owner_id = $1
           AND status <> 'archived'`,
        [ownerId]
    );

    return result.rows[0].total;
};

// Validate reference IDs and supported currencies
export const checkPropertyReferences = async (
    client: PoolClient,
    data: PropertyInput
) => {
    const result = await client.query<{
        city_exists: boolean;
        type_exists: boolean;
        amenity_count: number;
        currency_valid: boolean;
    }>(
        `SELECT
            EXISTS (
                SELECT 1 FROM cities WHERE id = $1
            ) AS city_exists,

            EXISTS (
                SELECT 1 FROM property_types WHERE id = $2
            ) AS type_exists,

            (
                SELECT COUNT(*)::int
                FROM amenities
                WHERE id = ANY($3::integer[])
            ) AS amenity_count,

            (
                EXISTS (
                    SELECT 1 FROM countries
                    WHERE currency = $4
                )
                OR $4 IN ('USD', 'EUR')
            ) AS currency_valid`,

        [
            data.city_id,
            data.property_type_id,
            data.amenity_ids,
            data.currency
        ]
    );

    return result.rows[0];
};

// Insert the new property
export const insertProperty = async (
    client: PoolClient,
    ownerId: number,
    data: PropertyInput
) => {
    const result = await client.query<{
        id: number;
        status: string;
        availability: string;
    }>(
        `INSERT INTO properties (
            owner_id,
            city_id,
            property_type_id,
            title,
            description,
            listing_type,
            rent_period,
            price,
            currency,
            area_sqm,
            bedrooms,
            bathrooms,
            address,
            latitude,
            longitude
        )
        VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8, $9, $10,
            $11, $12, $13, $14, $15
        )
        RETURNING id, status, availability`,
        [
            ownerId,
            data.city_id,
            data.property_type_id,
            data.title,
            data.description,
            data.listing_type,
            data.rent_period,
            data.price,
            data.currency,
            data.area_sqm,
            data.bedrooms,
            data.bathrooms,
            data.address,
            data.latitude,
            data.longitude
        ]
    );

    return result.rows[0];
};

// Replace amenities inside the same transaction
export const replaceAmenities = async (
    client: PoolClient,
    propertyId: number,
    amenityIds: number[]
) => {
    await client.query(
        `DELETE FROM property_amenities
         WHERE property_id = $1`,
        [propertyId]
    );

    if (amenityIds.length === 0) return;

    await client.query(
        `INSERT INTO property_amenities (
            property_id, amenity_id
         )
         SELECT $1::integer, amenity_id
         FROM UNNEST($2::integer[]) AS a(amenity_id)`,
        [propertyId, amenityIds]
    );
};

// Lock a property belonging to the authenticated owner
export const lockOwnedProperty = async (
    client: PoolClient,
    propertyId: number,
    ownerId: number
) => {
    const result = await client.query<{
        id: number;
        status: string;
        listing_type: "sale" | "rent";
        availability: Availability;
        has_coordinates: boolean;
    }>(
        `SELECT id, status, listing_type, availability,
                latitude IS NOT NULL AS has_coordinates
         FROM properties
         WHERE id = $1 AND owner_id = $2
         FOR UPDATE`,
        [propertyId, ownerId]
    );

    return result.rows[0];
};

// One query returns everything a dashboard row needs
export const findOwnerProperties = async (
    ownerId: number,
    page: number,
    limit: number
) => {
    const count = await pool.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM properties
         WHERE owner_id = $1`,
        [ownerId]
    );
    const total = count.rows[0].total;

    const properties = await pool.query(
        `SELECT p.id, p.title, p.price, p.currency,
                p.listing_type, p.rent_period,
                p.status, p.availability, p.created_at,
                c.name_en AS city_name_en,
                c.name_ar AS city_name_ar,
                t.name_en AS property_type_en,
                t.name_ar AS property_type_ar,
                cover.image_url AS cover_image_url,
                (SELECT COUNT(*)::int
                 FROM property_views v
                 WHERE v.property_id = p.id
                   AND v.viewed_at >= NOW() - INTERVAL '${VIEW_PERIOD_DAYS} days'
                ) AS recent_views
         FROM properties p
         JOIN cities c ON c.id = p.city_id
         JOIN property_types t ON t.id = p.property_type_id
         LEFT JOIN property_images cover
            ON cover.property_id = p.id AND cover.is_cover
         WHERE p.owner_id = $1
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT $2 OFFSET $3`,
        [ownerId, limit, (page - 1) * limit]
    );

    return {
        items: properties.rows,
        pagination: { page, limit, total, total_pages: Math.ceil(total / limit) }
    };
};

// Count all of the owner's listings, not only the page on screen
export const findOwnerSummary = async (ownerId: number) => {
    const result = await pool.query<{
        total: number;
        published: number;
        pending: number;
        used_listings: number;
        total_views: number;
        recent_views: number;
        listing_limit: number | null;
        plan_name_en: string | null;
        plan_name_ar: string | null;
    }>(
        `SELECT totals.*, views.*, plan.*
         FROM (
            SELECT COUNT(*)::int AS total,
                   COUNT(*) FILTER (
                       WHERE status = 'approved' AND availability = 'available'
                   )::int AS published,
                   COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
                   COUNT(*) FILTER (WHERE status <> 'archived')::int AS used_listings
            FROM properties
            WHERE owner_id = $1
         ) totals
         CROSS JOIN (
            -- Views of all the owner's listings, also archived ones
            SELECT COUNT(*)::int AS total_views,
                   COUNT(*) FILTER (
                       WHERE v.viewed_at >= NOW() - INTERVAL '${VIEW_PERIOD_DAYS} days'
                   )::int AS recent_views
            FROM property_views v
            JOIN properties p ON p.id = v.property_id
            WHERE p.owner_id = $1
         ) views
         LEFT JOIN (${CURRENT_PLAN}) plan ON true`,
        [ownerId]
    );

    return result.rows[0];
};

// Property details with location, amenities, images and public owner facts.
// Never add the owner's personal name, email or phone here.
export const findPropertyDetails = async (
    propertyId: number,
    ownerId?: number
) => {
    const isOwner = ownerId !== undefined;

    const condition = isOwner
        ? "p.owner_id = $2"
        : PUBLIC_LISTING;

    const values = isOwner
        ? [propertyId, ownerId]
        : [propertyId];

    const result = await pool.query(
        `SELECT
            p.id, p.owner_id, p.city_id,
            p.property_type_id, p.title,
            p.description, p.listing_type,
            p.rent_period, p.price, p.currency,
            p.area_sqm, p.bedrooms, p.bathrooms,
            p.address, p.latitude, p.longitude,
            p.status, p.availability,
            p.created_at, p.updated_at,

            (p.verified_at IS NOT NULL) AS is_verified,

            c.country_id,
            c.name_en AS city_name_en,
            c.name_ar AS city_name_ar,
            co.name_en AS country_name_en,
            co.name_ar AS country_name_ar,

            pt.name_en AS property_type_en,
            pt.name_ar AS property_type_ar,

            COALESCE((
                SELECT json_agg(
                    json_build_object(
                        'id', a.id,
                        'slug', a.slug,
                        'name_en', a.name_en,
                        'name_ar', a.name_ar
                    ) ORDER BY a.id
                )
                FROM property_amenities pa
                JOIN amenities a ON a.id = pa.amenity_id
                WHERE pa.property_id = p.id
            ), '[]'::json) AS amenities,

            COALESCE((
                SELECT json_agg(
                    json_build_object(
                        'id', pi.id,
                        'image_url', pi.image_url,
                        'image_type', pi.image_type,
                        'is_cover', pi.is_cover,
                        'sort_order', pi.sort_order
                    ) ORDER BY pi.sort_order, pi.id
                )
                FROM property_images pi
                WHERE pi.property_id = p.id
            ), '[]'::json) AS images

            , json_build_object(
                'business_name', u.business_name,
                'member_since', u.created_at,
                'published_listings', (
                    SELECT COUNT(*) FROM properties other
                    WHERE other.owner_id = u.id
                      AND other.status = 'approved'
                      AND other.availability = 'available'
                )
            ) AS owner

            ${isOwner ? ", p.review_note" : ""}

         FROM properties p
         JOIN cities c ON c.id = p.city_id
         JOIN countries co ON co.id = c.country_id
         JOIN property_types pt
            ON pt.id = p.property_type_id
         JOIN users u ON u.id = p.owner_id
         WHERE p.id = $1
           AND ${condition}`,
        values
    );

    return result.rows[0];
};

// Edit the listing and require a new review.
// Changing between sale and rent makes "sold" or "rented" meaningless,
// so availability starts again as "available".
export const updateProperty = async (
    client: PoolClient,
    propertyId: number,
    data: PropertyInput
) => {
    const result = await client.query(
        `UPDATE properties
         SET city_id = $2,
             property_type_id = $3,
             title = $4,
             description = $5,
             listing_type = $6::varchar,
             rent_period = $7,
             price = $8,
             currency = $9,
             area_sqm = $10,
             bedrooms = $11,
             bathrooms = $12,
             address = $13,
             latitude = $14,
             longitude = $15,
             availability = CASE
                WHEN listing_type = $6::varchar THEN availability
                ELSE 'available'
             END,
             status = 'draft',
             ${CLEAR_REVIEW}
         WHERE id = $1
         RETURNING id, status, availability`,
        [
            propertyId,
            data.city_id,
            data.property_type_id,
            data.title,
            data.description,
            data.listing_type,
            data.rent_period,
            data.price,
            data.currency,
            data.area_sqm,
            data.bedrooms,
            data.bathrooms,
            data.address,
            data.latitude,
            data.longitude
        ]
    );

    return result.rows[0];
};

export const updateAvailability = async (
    client: PoolClient,
    propertyId: number,
    availability: Availability
) => {
    const result = await client.query(
        `UPDATE properties
         SET availability = $2
         WHERE id = $1
         RETURNING id, status, availability`,
        [propertyId, availability]
    );

    return result.rows[0];
};

// "draft" when content changes, "pending" when the owner submits it
export const resetReview = async (
    client: PoolClient,
    propertyId: number,
    status: "draft" | "pending"
) => {
    const result = await client.query(
        `UPDATE properties
         SET status = $2, ${CLEAR_REVIEW}
         WHERE id = $1
         RETURNING id, status`,
        [propertyId, status]
    );

    return result.rows[0];
};

// Archive instead of deleting, so messages and history stay valid
export const archiveProperty = async (
    client: PoolClient,
    propertyId: number
) => {
    const result = await client.query(
        `UPDATE properties
         SET status = 'archived',
             verified_by = NULL,
             verified_at = NULL,
             featured_until = NULL
         WHERE id = $1
         RETURNING id, status`,
        [propertyId]
    );

    return result.rows[0];
};
