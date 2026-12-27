/** Messages between a customer and the owner of a listing. */
import { pool } from "../config/database";
import { sendToUser } from "../realtime/socket";
import { AppError } from "../utils/apiResponse";
import { inTransaction, type Db } from "../utils/transaction";
import { notify } from "./notifications-service";
import { getContactableProperty } from "./properties.service";

/** Opens the conversation about a listing, or returns the one that already exists. */
export async function startConversation(customerId: number, propertyId: number) {
    const listing = await getContactableProperty(propertyId, customerId);
    const { rows } = await pool.query<{ id: number }>(
        `INSERT INTO conversations (property_id, customer_id, owner_id) VALUES ($1, $2, $3)
         ON CONFLICT (property_id, customer_id, owner_id) DO UPDATE SET owner_id = EXCLUDED.owner_id
      RETURNING id`,
        [listing.id, customerId, listing.owner_id]
    );
    return rows[0];
}

export async function listConversations(userId: number) {
    const { rows } = await pool.query(
        `SELECT c.id, c.property_id, p.title, other.full_name AS other_name, other.status = 'active' AS can_reply,
                last.body AS last_message, COALESCE(last.created_at, c.created_at) AS last_activity,
                (SELECT count(*)::int FROM messages m
                  WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.read_at IS NULL) AS unread
           FROM conversations c
           JOIN properties p ON p.id = c.property_id
           JOIN users other ON other.id = CASE WHEN c.owner_id = $1 THEN c.customer_id ELSE c.owner_id END
           LEFT JOIN LATERAL (
                SELECT body, created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1
           ) last ON true
          WHERE $1 IN (c.customer_id, c.owner_id)
          ORDER BY last_activity DESC, c.id DESC
          LIMIT 200`,
        [userId]
    );
    return rows;
}

/** Outsiders get 404, so they cannot learn that a conversation exists. */
async function requireConversation(db: Db, id: number, userId: number) {
    const { rows } = await db.query<{ property_id: number; customer_id: number; owner_id: number; title: string }>(
        `SELECT c.property_id, c.customer_id, c.owner_id, p.title
           FROM conversations c JOIN properties p ON p.id = c.property_id
          WHERE c.id = $1 AND $2 IN (c.customer_id, c.owner_id)`,
        [id, userId]
    );
    if (!rows[0]) throw new AppError(404, "Conversation not found", "NOT_FOUND");
    return rows[0];
}

/** Up to `limit` messages, oldest first. `before` is a message ID, for loading older ones. */
export async function listMessages(userId: number, conversationId: number, limit: number, before?: number) {
    await requireConversation(pool, conversationId, userId);
    const { rows } = await pool.query(
        `SELECT id, body, sender_id, read_at, created_at FROM messages
          WHERE conversation_id = $1 AND ($2::int IS NULL OR id < $2)
          ORDER BY id DESC LIMIT $3`,
        [conversationId, before ?? null, limit]
    );
    return rows.reverse();
}

export async function sendMessage(userId: number, conversationId: number, body: string) {
    const { message, recipientId } = await inTransaction(async (client) => {
        const conversation = await requireConversation(client, conversationId, userId);
        const recipientId = conversation.owner_id === userId ? conversation.customer_id : conversation.owner_id;

        // The lock makes quick messages take turns, so they create one notification and not several
        const recipient = await client.query(
            `SELECT 1 FROM users WHERE id = $1 AND status = 'active' FOR NO KEY UPDATE`, [recipientId]
        );
        if (!recipient.rowCount) throw new AppError(409, "This account is no longer available", "RECIPIENT_UNAVAILABLE");

        const { rows } = await client.query(
            `INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1, $2, $3)
          RETURNING id, body, sender_id, read_at, created_at`,
            [conversationId, userId, body]
        );

        const unread = await client.query(
            `SELECT 1 FROM notifications
              WHERE user_id = $1 AND type = 'message' AND read_at IS NULL AND payload->>'conversationId' = $2::int::text`,
            [recipientId, conversationId]
        );
        if (!unread.rowCount) {
            await notify(client, recipientId, {
                type: "message",
                title: "New message",
                body: conversation.title,
                payload: { conversationId, propertyId: conversation.property_id },
            });
        }
        return { message: rows[0], recipientId };
    });

    sendToUser(recipientId, "message", { conversationId });
    sendToUser(recipientId, "notification");
    sendToUser(userId, "message", { conversationId }); // the sender's other tabs
    return message;
}

export async function markConversationRead(userId: number, conversationId: number) {
    const conversation = await requireConversation(pool, conversationId, userId);
    const { rowCount } = await pool.query(
        `UPDATE messages SET read_at = now() WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL`,
        [conversationId, userId]
    );
    await pool.query(
        `UPDATE notifications SET read_at = now()
          WHERE user_id = $1 AND type = 'message' AND read_at IS NULL AND payload->>'conversationId' = $2::int::text`,
        [userId, conversationId]
    );
    if (!rowCount) return;

    // The sender sees "Read", and the reader's own counters go down
    sendToUser(conversation.customer_id, "message", { conversationId });
    sendToUser(conversation.owner_id, "message", { conversationId });
}
