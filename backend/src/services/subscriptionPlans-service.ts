/** Subscription plans: what admins manage and what owners can buy (AQR-57). */
import { pool } from "../config/database";
import { AppError } from "../utils/apiResponse";

export const FREE_PLAN_CODE = "free";

// price is returned as a number (the column is NUMERIC, which pg sends as text).
const COLUMNS = `id, code, name_en, name_ar, price::float8 AS price, currency, duration_days, listing_limit, featured_limit, is_active`;

interface PlanFields {
    nameEn: string; nameAr: string; price: number; durationDays: number;
    listingLimit: number; featuredLimit: number; isActive: boolean;
}

/** Plans an owner can choose from. */
export async function listActivePlans() {
    const { rows } = await pool.query(`SELECT ${COLUMNS} FROM subscription_plans WHERE is_active ORDER BY price, id`);
    return rows;
}

/** All plans for admins, with how many owners are on each right now. */
export async function listAllPlans() {
    const { rows } = await pool.query(
        `SELECT ${COLUMNS},
                (SELECT count(*)::int FROM subscriptions s
                  WHERE s.plan_id = subscription_plans.id AND s.status = 'active' AND s.ends_at > now()) AS subscriber_count
           FROM subscription_plans ORDER BY price, id`
    );
    return rows;
}

export async function createPlan(f: PlanFields & { code: string }) {
    assertLimits(f.listingLimit, f.featuredLimit);
    if (f.code === FREE_PLAN_CODE) throw new AppError(409, "The free plan already exists", "DUPLICATE");
    await assertNameFree(f.code, f.nameEn);
    try {
        const { rows } = await pool.query(
            `INSERT INTO subscription_plans (code, name_en, name_ar, price, duration_days, listing_limit, featured_limit, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
            [f.code, f.nameEn, f.nameAr, f.price, f.durationDays, f.listingLimit, f.featuredLimit, f.isActive]
        );
        return rows[0];
    } catch (error) {
        if ((error as { code?: string }).code === "23505") throw new AppError(409, "A plan with this code or name already exists", "DUPLICATE");
        throw error;
    }
}

/**
 * Changes apply to new purchases only: every subscription keeps the price and limits it was bought with.
 * Lowering a limit never removes existing listings; it only blocks new ones.
 */
export async function updatePlan(id: number, f: Partial<PlanFields>) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const current = (await client.query(
            `SELECT code, price::float8 AS price, listing_limit, featured_limit FROM subscription_plans WHERE id = $1 FOR UPDATE`, [id]
        )).rows[0];
        if (!current) throw new AppError(404, "Plan not found", "NOT_FOUND");

        assertLimits(f.listingLimit ?? current.listing_limit, f.featuredLimit ?? current.featured_limit);
        if (current.code === FREE_PLAN_CODE) {
            // The free plan is what every owner without a paid plan gets, so it must stay on and stay free.
            if (f.isActive === false) throw new AppError(400, "The free plan cannot be deactivated", "FREE_PLAN_LOCKED");
            if (f.price !== undefined && f.price !== 0) throw new AppError(400, "The free plan must cost 0", "FREE_PLAN_LOCKED");
        }
        if (f.nameEn !== undefined) await assertNameFree(null, f.nameEn, id, client);

        const { rows } = await client.query(
            `UPDATE subscription_plans SET name_en = COALESCE($2, name_en), name_ar = COALESCE($3, name_ar),
                    price = COALESCE($4, price), duration_days = COALESCE($5, duration_days),
                    listing_limit = COALESCE($6, listing_limit), featured_limit = COALESCE($7, featured_limit),
                    is_active = COALESCE($8, is_active)
              WHERE id = $1 RETURNING ${COLUMNS}`,
            [id, f.nameEn ?? null, f.nameAr ?? null, f.price ?? null, f.durationDays ?? null,
                f.listingLimit ?? null, f.featuredLimit ?? null, f.isActive ?? null]
        );
        await client.query("COMMIT");
        return rows[0];
    } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        if ((error as { code?: string }).code === "23505") throw new AppError(409, "A plan with this name already exists", "DUPLICATE");
        throw error;
    } finally {
        client.release();
    }
}

function assertLimits(listingLimit: number, featuredLimit: number) {
    if (featuredLimit > listingLimit) {
        throw new AppError(400, "Featured placements cannot exceed the listing limit", "INVALID_LIMITS");
    }
}

// The table only protects the code; compare names without case here.
async function assertNameFree(code: string | null, nameEn: string, exceptId = 0, db: { query: typeof pool.query } = pool) {
    const { rowCount } = await db.query(
        `SELECT 1 FROM subscription_plans WHERE id <> $1 AND (code = $2 OR lower(name_en) = lower($3))`,
        [exceptId, code, nameEn]
    );
    if (rowCount) throw new AppError(409, "A plan with this code or name already exists", "DUPLICATE");
}
