import { pool } from "../config/database";
import { AppError } from "../utils/apiResponse";
import { sendToUser } from "../realtime/socket";
import { inTransaction } from "../utils/transaction";
import { sendListingAlerts } from "./listingAlerts-service";

// ───────────────────── Moderation rules (pure, unit-tested) ─────────────────────
/**
 * Pure moderation rules for property listings (AQR-54). No database access here,
 * so every transition can be unit-tested. The service applies the returned patch.
 *
 * Statuses: draft -> pending -> approved | rejected -> archived.
 * Verification is a badge that only an approved listing can carry
 * (the database also enforces: verified_at IS NULL OR status = 'approved').
 */
export type PropertyStatus =
    | "draft"
    | "pending"
    | "approved"
    | "rejected"
    | "archived";

export const MODERATION_ACTIONS = [
    "approve",
    "reject",
    "verify",
    "unverify",
    "archive",
] as const;

export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

/** Actions that must explain themselves to the owner. */
const NOTE_REQUIRED: ReadonlySet<ModerationAction> = new Set([
    "reject",
    "archive",
]);

export interface ModerationState {
    status: PropertyStatus;
    reviewed_by: number | null;
    reviewed_at: Date | null;
    review_note: string | null;
    verified_by: number | null;
    verified_at: Date | null;
    featured_until: Date | null;
}

export function planModeration(
    current: ModerationState,
    action: ModerationAction,
    adminId: number,
    note: string | null,
    now: Date = new Date()
): ModerationState {
    const cleanNote = note?.trim() || null;

    if (NOTE_REQUIRED.has(action) && !cleanNote) {
        throw new AppError(400, `A note is required to ${action} a listing`, "NOTE_REQUIRED");
    }

    const next: ModerationState = { ...current };

    switch (action) {
        case "approve":
            requireStatus(current, ["pending"], action);
            next.status = "approved";
            setReview(next, adminId, cleanNote, now);
            return next;

        case "reject":
            requireStatus(current, ["pending"], action);
            next.status = "rejected";
            setReview(next, adminId, cleanNote, now);
            clearVerification(next);
            next.featured_until = null;
            return next;

        case "archive":
            if (current.status === "archived") {
                throw invalidTransition(current.status, action);
            }
            next.status = "archived";
            setReview(next, adminId, cleanNote, now);
            clearVerification(next);
            next.featured_until = null;
            return next;

        case "verify":
            requireStatus(current, ["approved"], action);
            if (current.verified_at) {
                throw new AppError(409, "This listing is already verified", "ALREADY_VERIFIED");
            }
            next.verified_by = adminId;
            next.verified_at = now;
            return next;

        case "unverify":
            if (!current.verified_at) {
                throw new AppError(409, "This listing is not verified", "NOT_VERIFIED");
            }
            clearVerification(next);
            return next;
    }
}

function setReview(
    state: ModerationState,
    adminId: number,
    note: string | null,
    now: Date
): void {
    state.reviewed_by = adminId;
    state.reviewed_at = now;
    state.review_note = note;
}

function clearVerification(state: ModerationState): void {
    state.verified_by = null;
    state.verified_at = null;
}

function requireStatus(
    current: ModerationState,
    allowed: PropertyStatus[],
    action: ModerationAction
): void {
    if (!allowed.includes(current.status)) {
        throw invalidTransition(current.status, action);
    }
}

function invalidTransition(status: PropertyStatus, action: ModerationAction): AppError {
    return new AppError(
        409,
        `Cannot ${action} a listing that is ${status}`,
        "INVALID_TRANSITION"
    );
}

/** Escape LIKE wildcards so a search for "50%" does not match everything. */
function likePattern(term: string): string {
    return `%${term.replace(/[\\%_]/g, "\\$&")}%`;
}

// ───────────────────────────── Users ─────────────────────────────

export interface ListUsersInput {
    page: number;
    limit: number;
    role?: string;
    status?: string;
    q?: string;
}

export async function listUsers(input: ListUsersInput) {
    const where: string[] = [];
    const params: unknown[] = [];

    if (input.role) {
        params.push(input.role);
        where.push(`role = $${params.length}`);
    }
    if (input.status) {
        params.push(input.status);
        where.push(`status = $${params.length}`);
    }
    if (input.q) {
        params.push(likePattern(input.q));
        where.push(
            `(full_name ILIKE $${params.length} ESCAPE '\\' OR email ILIKE $${params.length} ESCAPE '\\')`
        );
    }

    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const total = await pool.query<{ count: string }>(
        `SELECT count(*) FROM users ${clause}`,
        params
    );

    // Never select password_hash.
    const { rows } = await pool.query(
        `SELECT id, full_name, email, phone, business_name, role, status, created_at, updated_at
           FROM users ${clause}
          ORDER BY created_at DESC, id DESC
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, input.limit, (input.page - 1) * input.limit]
    );

    return { rows, total: Number(total.rows[0].count) };
}

export async function updateUserStatus(
    adminId: number,
    targetId: number,
    status: "active" | "suspended"
) {
    if (adminId === targetId) {
        throw new AppError(400, "You cannot change your own account status", "SELF_ACTION");
    }

    return inTransaction(async (client) => {
        const found = await client.query<{ role: string; status: string }>(
            "SELECT role, status FROM users WHERE id = $1 FOR UPDATE",
            [targetId]
        );
        const target = found.rows[0];

        if (!target) {
            throw new AppError(404, "User not found", "NOT_FOUND");
        }
        if (target.role === "admin") {
            throw new AppError(403, "Admin accounts cannot be suspended here", "ADMIN_PROTECTED");
        }
        if (target.status === status) {
            throw new AppError(409, `User is already ${status}`, "NO_CHANGE");
        }

        const updated = await client.query(
            `UPDATE users SET status = $2 WHERE id = $1
         RETURNING id, full_name, email, role, status, updated_at`,
            [targetId, status]
        );

        return updated.rows[0];
    });
}

// ──────────────────────────── Properties ────────────────────────────

export interface ListPropertiesInput {
    page: number;
    limit: number;
    status: string;
    verified?: boolean;
    q?: string;
}

export async function listProperties(input: ListPropertiesInput) {
    const params: unknown[] = [input.status];
    const where: string[] = ["p.status = $1"];

    if (input.verified !== undefined) {
        where.push(input.verified ? "p.verified_at IS NOT NULL" : "p.verified_at IS NULL");
    }
    if (input.q) {
        params.push(likePattern(input.q));
        where.push(`p.title ILIKE $${params.length} ESCAPE '\\'`);
    }

    const clause = `WHERE ${where.join(" AND ")}`;

    const total = await pool.query<{ count: string }>(
        `SELECT count(*) FROM properties p ${clause}`,
        params
    );

    // Oldest first for the pending queue, so nothing waits forever.
    const order = input.status === "pending" ? "ASC" : "DESC";

    const { rows } = await pool.query(
        `SELECT p.id, p.title, p.listing_type, p.price, p.currency, p.status,
                p.review_note, p.reviewed_at, p.verified_at, p.created_at,
                u.id AS owner_id, u.full_name AS owner_name, u.email AS owner_email,
                ci.name_en AS city_en, co.name_en AS country_en, pt.slug AS property_type
           FROM properties p
           JOIN users u ON u.id = p.owner_id
           JOIN cities ci ON ci.id = p.city_id
           JOIN countries co ON co.id = ci.country_id
           JOIN property_types pt ON pt.id = p.property_type_id
           ${clause}
          ORDER BY p.created_at ${order}, p.id ${order}
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, input.limit, (input.page - 1) * input.limit]
    );

    return { rows, total: Number(total.rows[0].count) };
}

export async function getProperty(id: number) {
    const property = await pool.query(
        `SELECT p.*, u.full_name AS owner_name, u.email AS owner_email, u.status AS owner_status,
                ci.name_en AS city_en, ci.name_ar AS city_ar,
                co.name_en AS country_en, co.name_ar AS country_ar,
                pt.slug AS property_type
           FROM properties p
           JOIN users u ON u.id = p.owner_id
           JOIN cities ci ON ci.id = p.city_id
           JOIN countries co ON co.id = ci.country_id
           JOIN property_types pt ON pt.id = p.property_type_id
          WHERE p.id = $1`,
        [id]
    );

    if (!property.rows[0]) {
        throw new AppError(404, "Property not found", "NOT_FOUND");
    }

    const [images, amenities] = await Promise.all([
        pool.query(
            `SELECT id, image_url, image_type, sort_order, is_cover
               FROM property_images WHERE property_id = $1 ORDER BY sort_order, id`,
            [id]
        ),
        pool.query(
            `SELECT a.slug, a.name_en, a.name_ar
               FROM property_amenities pa JOIN amenities a ON a.id = pa.amenity_id
              WHERE pa.property_id = $1 ORDER BY a.name_en`,
            [id]
        ),
    ]);

    return { ...property.rows[0], images: images.rows, amenities: amenities.rows };
}

const NOTIFICATION_TEXT: Record<ModerationAction, { title: string; body: string } | null> = {
    approve: {
        title: "Your listing was approved",
        body: "Your property is now published on AQARIVO.",
    },
    reject: {
        title: "Your listing was rejected",
        body: "An administrator reviewed your property and rejected it.",
    },
    archive: {
        title: "Your listing was archived",
        body: "An administrator archived your property. It is no longer public.",
    },
    verify: {
        title: "Your listing was verified",
        body: "Your property now carries the verified badge.",
    },
    unverify: null,
};

export async function moderateProperty(
    adminId: number,
    propertyId: number,
    action: ModerationAction,
    note: string | null
) {
    const notified = new Set<number>();

    const saved = await inTransaction(async (client) => {
        // Lock the row so two admins cannot act on the same listing at once.
        const found = await client.query<ModerationState & { owner_id: number }>(
            `SELECT owner_id, status, reviewed_by, reviewed_at, review_note,
                    verified_by, verified_at, featured_until
               FROM properties WHERE id = $1 FOR UPDATE`,
            [propertyId]
        );
        const current = found.rows[0];

        if (!current) {
            throw new AppError(404, "Property not found", "NOT_FOUND");
        }

        const next = planModeration(current, action, adminId, note);

        const updated = await client.query(
            `UPDATE properties
            SET status = $2, reviewed_by = $3, reviewed_at = $4, review_note = $5,
                verified_by = $6, verified_at = $7, featured_until = $8
          WHERE id = $1
      RETURNING id, owner_id, title, status, review_note, reviewed_by, reviewed_at,
                verified_by, verified_at, featured_until, updated_at`,
            [
                propertyId,
                next.status,
                next.reviewed_by,
                next.reviewed_at,
                next.review_note,
                next.verified_by,
                next.verified_at,
                next.featured_until,
            ]
        );

        // Same transaction: the owner is told if, and only if, the change was saved.
        const text = NOTIFICATION_TEXT[action];
        if (text) {
            await client.query(
                `INSERT INTO notifications (user_id, type, title, body, payload)
         VALUES ($1, 'property_review', $2, $3, $4::jsonb)`,
                [
                    current.owner_id,
                    text.title,
                    text.body,
                    JSON.stringify({
                        propertyId,
                        action,
                        status: next.status,
                        note: next.review_note,
                    }),
                ]
            );
            notified.add(current.owner_id);
        }

        // The listing just became public: tell the customers who are waiting for it.
        if (action === "approve") {
            for (const userId of await sendListingAlerts(client, updated.rows[0])) notified.add(userId);
        }

        return updated.rows[0];
    });

    for (const userId of notified) sendToUser(userId, "notification");
    return saved;
}
