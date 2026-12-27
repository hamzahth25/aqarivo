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

// ---------------------------------------------------------------------------------------------
// Platform statistics for admins (AQR-64)
// ---------------------------------------------------------------------------------------------

const DAY_MS = 86_400_000;

/**
 * Every number the admin dashboard shows, from ONE consistent snapshot of the database (a read-only
 * repeatable-read transaction), so totals, per-status counts and daily rows always agree with each other
 * even while people are using the site.
 *
 * "Now" figures (users, listings by status, open reports, active plans) ignore the date range.
 * "In period" figures use it. Days are UTC days; `to` is included.
 */
export async function getPlatformStats(from: string, to: string) {
    const start = new Date(`${from}T00:00:00Z`);
    const end = new Date(new Date(`${to}T00:00:00Z`).getTime() + DAY_MS); // exclusive
    const db = await pool.connect();
    try {
        await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
        const range = [start, end];

        const users = (await db.query(
            `SELECT count(*)::int AS total,
                    count(*) FILTER (WHERE role = 'customer')::int AS customers,
                    count(*) FILTER (WHERE role = 'owner')::int AS owners,
                    count(*) FILTER (WHERE role = 'admin')::int AS admins,
                    count(*) FILTER (WHERE status = 'suspended')::int AS suspended,
                    count(*) FILTER (WHERE created_at >= $1 AND created_at < $2)::int AS new_in_period
               FROM users`, range)).rows[0];

        const listings = (await db.query(
            `SELECT count(*)::int AS total,
                    count(*) FILTER (WHERE status = 'draft')::int AS draft,
                    count(*) FILTER (WHERE status = 'pending')::int AS pending,
                    count(*) FILTER (WHERE status = 'approved')::int AS approved,
                    count(*) FILTER (WHERE status = 'rejected')::int AS rejected,
                    count(*) FILTER (WHERE status = 'archived')::int AS archived,
                    count(*) FILTER (WHERE verified_at IS NOT NULL)::int AS verified,
                    count(*) FILTER (WHERE status = 'approved' AND featured_until > now())::int AS featured_now,
                    count(*) FILTER (WHERE created_at >= $1 AND created_at < $2)::int AS new_in_period
               FROM properties`, range)).rows[0];

        const reports = (await db.query(
            `SELECT count(*)::int AS total,
                    count(*) FILTER (WHERE status = 'pending')::int AS pending,
                    count(*) FILTER (WHERE status = 'reviewing')::int AS reviewing,
                    count(*) FILTER (WHERE status = 'resolved')::int AS resolved,
                    count(*) FILTER (WHERE status = 'dismissed')::int AS dismissed,
                    count(*) FILTER (WHERE created_at >= $1 AND created_at < $2)::int AS new_in_period
               FROM reports`, range)).rows[0];

        const byPlan = (await db.query(
            `SELECT pl.code, pl.name_en AS name, pl.price::float8 AS price, pl.is_active,
                    count(s.id) FILTER (WHERE s.status = 'active' AND s.ends_at > now())::int AS active
               FROM subscription_plans pl LEFT JOIN subscriptions s ON s.plan_id = pl.id
              GROUP BY pl.id ORDER BY pl.price, pl.id`)).rows;
        const started = (await db.query(
            `SELECT count(*)::int AS n FROM subscriptions WHERE status IN ('active', 'expired') AND starts_at >= $1 AND starts_at < $2`, range)).rows[0];

        const payments = (await db.query(
            `SELECT count(*) FILTER (WHERE status = 'paid' AND paid_at >= $1 AND paid_at < $2)::int AS paid_in_period,
                    COALESCE(sum(amount) FILTER (WHERE status = 'paid' AND paid_at >= $1 AND paid_at < $2), 0)::float8 AS revenue_in_period,
                    COALESCE(sum(amount) FILTER (WHERE status = 'paid'), 0)::float8 AS revenue_all_time,
                    count(*) FILTER (WHERE status = 'pending')::int AS pending,
                    count(*) FILTER (WHERE status = 'failed' AND created_at >= $1 AND created_at < $2)::int AS failed_in_period,
                    count(*) FILTER (WHERE status = 'refunded')::int AS refunded
               FROM payments`, range)).rows[0];

        const views = (await db.query(
            `SELECT count(*) FILTER (WHERE viewed_at >= $1 AND viewed_at < $2)::int AS in_period, count(*)::int AS all_time FROM property_views`, range)).rows[0];

        const daily = (await db.query(
            `SELECT to_char(d, 'YYYY-MM-DD') AS date,
                    COALESCE(u.n, 0)::int AS new_users, COALESCE(l.n, 0)::int AS new_listings,
                    COALESCE(v.n, 0)::int AS views, COALESCE(r.amount, 0)::float8 AS revenue
               FROM generate_series($3::timestamp, $4::timestamp, interval '1 day') AS d
               LEFT JOIN (SELECT date_trunc('day', created_at AT TIME ZONE 'UTC') AS day, count(*) AS n FROM users
                           WHERE created_at >= $1 AND created_at < $2 GROUP BY 1) u ON u.day = d
               LEFT JOIN (SELECT date_trunc('day', created_at AT TIME ZONE 'UTC') AS day, count(*) AS n FROM properties
                           WHERE created_at >= $1 AND created_at < $2 GROUP BY 1) l ON l.day = d
               LEFT JOIN (SELECT date_trunc('day', viewed_at AT TIME ZONE 'UTC') AS day, count(*) AS n FROM property_views
                           WHERE viewed_at >= $1 AND viewed_at < $2 GROUP BY 1) v ON v.day = d
               LEFT JOIN (SELECT date_trunc('day', paid_at AT TIME ZONE 'UTC') AS day, sum(amount) AS amount FROM payments
                           WHERE status = 'paid' AND paid_at >= $1 AND paid_at < $2 GROUP BY 1) r ON r.day = d
              ORDER BY d`, [start, end, from, to])).rows;

        await db.query("COMMIT");
        return {
            period: { from, to, days: daily.length },
            // The views are view events, as in the owner analytics: never unique visitors.
            metric: { views: "view events", unique_visitors: false, currency: "USD" },
            users,
            listings: {
                total: listings.total, verified: listings.verified, featured_now: listings.featured_now, new_in_period: listings.new_in_period,
                by_status: { draft: listings.draft, pending: listings.pending, approved: listings.approved, rejected: listings.rejected, archived: listings.archived },
            },
            reports: {
                total: reports.total, open: reports.pending + reports.reviewing, new_in_period: reports.new_in_period,
                by_status: { pending: reports.pending, reviewing: reports.reviewing, resolved: reports.resolved, dismissed: reports.dismissed },
            },
            subscriptions: { active: byPlan.reduce((sum, p) => sum + p.active, 0), started_in_period: started.n, by_plan: byPlan },
            payments,
            views,
            daily,
        };
    } catch (error) {
        await db.query("ROLLBACK").catch(() => undefined);
        throw error;
    } finally {
        db.release();
    }
}
