/** In-app notifications and the unread counters shown in the page header. */
import { pool } from "../config/database";
import { AppError } from "../utils/apiResponse";
import type { Db } from "../utils/transaction";

export interface NotificationInput {
    type: "appointment" | "message" | "property_review" | "subscription" | "price_change" | "saved_search";
    title: string;
    body: string;
    /** IDs only. The website uses them to link to the right page. */
    payload: Record<string, number | string | null>;
}

/** Call inside the transaction of the change itself, so both are saved or neither. */
export async function notify(db: Db, userId: number, { type, title, body, payload }: NotificationInput) {
    await db.query(
        `INSERT INTO notifications (user_id, type, title, body, payload) VALUES ($1, $2, $3, $4, $5)`,
        [userId, type, title, body, payload]
    );
}

export async function listNotifications(userId: number, page: number, limit: number) {
    const [list, count] = await Promise.all([
        pool.query(
            `SELECT id, type, title, body, payload, read_at, created_at
               FROM notifications WHERE user_id = $1
              ORDER BY id DESC LIMIT $2 OFFSET $3`,
            [userId, limit, (page - 1) * limit]
        ),
        pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM notifications WHERE user_id = $1`, [userId]),
    ]);
    return { rows: list.rows, total: count.rows[0].total };
}

export async function getUnread(userId: number) {
    const { rows } = await pool.query<{ notifications: number; messages: number }>(
        `SELECT (SELECT count(*)::int FROM notifications WHERE user_id = $1 AND read_at IS NULL) AS notifications,
                (SELECT count(*)::int FROM messages m JOIN conversations c ON c.id = m.conversation_id
                  WHERE $1 IN (c.customer_id, c.owner_id) AND m.sender_id <> $1 AND m.read_at IS NULL) AS messages`,
        [userId]
    );
    return rows[0];
}

export async function markRead(userId: number, id: number) {
    const { rowCount } = await pool.query(
        `UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = $2 AND user_id = $1`, [userId, id]
    );
    if (!rowCount) throw new AppError(404, "Notification not found", "NOT_FOUND");
}

export async function markAllRead(userId: number) {
    await pool.query(`UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL`, [userId]);
}
