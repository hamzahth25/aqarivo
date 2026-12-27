/** Saved search filters, with an alert when a new listing matches. */
import { pool } from "../config/database";
import { AppError } from "../utils/apiResponse";

const MAX_SEARCHES = 30;

export async function listSearches(userId: number) {
    const { rows } = await pool.query(
        `SELECT id, name, filters, alerts_enabled, created_at FROM saved_searches WHERE user_id = $1 ORDER BY id DESC`,
        [userId]
    );
    return rows;
}

export async function createSearch(userId: number, name: string, filters: Record<string, string>) {
    const { rows } = await pool.query(
        `INSERT INTO saved_searches (user_id, name, filters)
         SELECT $1, $2, $3 WHERE (SELECT count(*) FROM saved_searches WHERE user_id = $1) < $4
      RETURNING id, name, filters, alerts_enabled, created_at`,
        [userId, name, filters, MAX_SEARCHES]
    );
    if (!rows[0]) throw new AppError(409, `You can keep up to ${MAX_SEARCHES} saved searches`, "SEARCH_LIMIT");
    return rows[0];
}

export async function setAlerts(userId: number, id: number, enabled: boolean) {
    const { rowCount } = await pool.query(
        `UPDATE saved_searches SET alerts_enabled = $3 WHERE id = $2 AND user_id = $1`, [userId, id, enabled]
    );
    if (!rowCount) throw new AppError(404, "Saved search not found", "NOT_FOUND");
}

export async function deleteSearch(userId: number, id: number) {
    const { rowCount } = await pool.query(`DELETE FROM saved_searches WHERE id = $2 AND user_id = $1`, [userId, id]);
    if (!rowCount) throw new AppError(404, "Saved search not found", "NOT_FOUND");
}
