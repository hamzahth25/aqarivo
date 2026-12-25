/**
 * Listing analytics (AQR-63). The numbers are COUNTS OF VIEW EVENTS from property_views: someone who
 * opens a listing five times is five views. They are never "unique visitors".
 * Views are recorded by the property pages (Hamza); this module only reads them.
 */
import { pool } from "../config/database";
import { AppError } from "../utils/apiResponse";

/** Midnight (UTC) of the first day shown, as a timestamp without time zone. Days are UTC days. */
const PERIOD_START = `date_trunc('day', now() AT TIME ZONE 'UTC') - make_interval(days => $2::int - 1)`;

export async function getOwnerAnalytics(ownerId: number, days: number, propertyId?: number) {
    let property: { id: number; title: string } | null = null;
    if (propertyId !== undefined) {
        // Someone else's listing looks the same as a missing one, so its existence is not revealed.
        const found = await pool.query<{ id: number; title: string }>(
            `SELECT id, title FROM properties WHERE id = $1 AND owner_id = $2`, [propertyId, ownerId]
        );
        if (!found.rows[0]) throw new AppError(404, "Property not found", "NOT_FOUND");
        property = found.rows[0];
    }

    // One row per day of the period, including days with no views.
    const daily = await pool.query<{ date: string; views: number }>(
        `SELECT to_char(d, 'YYYY-MM-DD') AS date, COALESCE(c.views, 0)::int AS views
           FROM generate_series(${PERIOD_START}, date_trunc('day', now() AT TIME ZONE 'UTC'), interval '1 day') AS d
           LEFT JOIN (
                SELECT date_trunc('day', v.viewed_at AT TIME ZONE 'UTC') AS day, count(*) AS views
                  FROM property_views v JOIN properties p ON p.id = v.property_id
                 WHERE p.owner_id = $1 AND ($3::int IS NULL OR p.id = $3)
                   AND (v.viewed_at AT TIME ZONE 'UTC') >= ${PERIOD_START}
                 GROUP BY 1
           ) c ON c.day = d
          ORDER BY d`,
        [ownerId, days, propertyId ?? null]
    );

    const listings = await pool.query(
        `SELECT p.id, p.title, p.status, p.availability,
                count(v.id) FILTER (WHERE (v.viewed_at AT TIME ZONE 'UTC') >= ${PERIOD_START})::int AS views_period,
                count(v.id)::int AS views_total,
                max(v.viewed_at) AS last_viewed_at
           FROM properties p LEFT JOIN property_views v ON v.property_id = p.id
          WHERE p.owner_id = $1 AND p.status <> 'draft' AND ($3::int IS NULL OR p.id = $3)
          GROUP BY p.id
          ORDER BY views_period DESC, views_total DESC, p.id DESC
          LIMIT 100`,
        [ownerId, days, propertyId ?? null]
    );

    // Exact even when the listing table above is cut at 100 rows.
    const allTime = await pool.query<{ views: number }>(
        `SELECT count(*)::int AS views FROM property_views v JOIN properties p ON p.id = v.property_id
          WHERE p.owner_id = $1 AND ($2::int IS NULL OR p.id = $2)`,
        [ownerId, propertyId ?? null]
    );

    const rows = daily.rows;
    return {
        period: { days, from: rows[0].date, to: rows[rows.length - 1].date },
        // Said in the response itself so no client can present these as people.
        metric: { name: "views", counts: "view events", unique_visitors: false },
        property,
        totals: {
            views_period: rows.reduce((sum, r) => sum + r.views, 0),
            views_all_time: allTime.rows[0].views,
            listings: listings.rows.length,
        },
        daily: rows,
        listings: listings.rows,
    };
}
