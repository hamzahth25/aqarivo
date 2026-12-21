/** Property reports (AQR-55). */
import { pool } from "../config/database";
import { AppError } from "../utils/apiResponse";

export async function createReport(
    reporterId: number,
    propertyId: number,
    reason: string,
    details: string | null
) {
    // Only listings the public can see may be reported: approved, with an active owner.
    // Anything else answers "not found" so hidden listings are not revealed.
    const found = await pool.query<{ owner_id: number }>(
        `SELECT p.owner_id
           FROM properties p JOIN users u ON u.id = p.owner_id
          WHERE p.id = $1 AND p.status = 'approved' AND u.status = 'active'`,
        [propertyId]
    );

    if (!found.rows[0]) {
        throw new AppError(404, "Property not found", "NOT_FOUND");
    }
    if (found.rows[0].owner_id === reporterId) {
        throw new AppError(400, "You cannot report your own listing", "OWN_LISTING");
    }

    try {
        // Return nothing about the owner or about other people's reports.
        const { rows } = await pool.query(
            `INSERT INTO reports (property_id, reporter_id, reason, details)
             VALUES ($1, $2, $3, $4)
          RETURNING id, property_id, reason, details, status, created_at`,
            [propertyId, reporterId, reason, details]
        );
        return rows[0];
    } catch (error) {
        // The unique index one_open_report also covers two requests sent at the same moment.
        if ((error as { constraint?: string }).constraint === "one_open_report") {
            throw new AppError(409, "You already have an open report for this listing", "ALREADY_REPORTED");
        }
        throw error;
    }
}

export async function listReports(input: { page: number; limit: number; status?: string }) {
    const params: unknown[] = input.status ? [input.status] : [];
    const clause = input.status ? "WHERE r.status = $1" : "";

    const total = await pool.query<{ count: string }>(`SELECT count(*) FROM reports r ${clause}`, params);

    // Open reports first, oldest first, so nothing waits forever.
    const { rows } = await pool.query(
        `SELECT r.id, r.reason, r.details, r.status, r.resolution_note, r.created_at, r.reviewed_at,
                p.id AS property_id, p.title AS property_title, p.status AS property_status,
                u.full_name AS reporter_name, u.email AS reporter_email
           FROM reports r
           JOIN properties p ON p.id = r.property_id
           JOIN users u ON u.id = r.reporter_id
           ${clause}
          ORDER BY (r.status IN ('pending','reviewing')) DESC, r.created_at, r.id
          LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, input.limit, (input.page - 1) * input.limit]
    );

    return { rows, total: Number(total.rows[0].count) };
}

/** pending -> reviewing -> resolved | dismissed. A closed report cannot be changed. */
export async function updateReport(
    adminId: number,
    reportId: number,
    status: "reviewing" | "resolved" | "dismissed",
    note: string | null
) {
    if (status !== "reviewing" && !note) {
        throw new AppError(400, "A note is required to close a report", "NOTE_REQUIRED");
    }

    // The WHERE clause makes the check and the change one atomic step.
    const updated = await pool.query(
        `UPDATE reports
            SET status = $2::varchar, reviewed_by = $3, reviewed_at = now(),
                resolution_note = COALESCE($4, resolution_note)
          WHERE id = $1 AND status IN ('pending','reviewing') AND status <> $2::varchar
      RETURNING id, property_id, status, resolution_note, reviewed_by, reviewed_at`,
        [reportId, status, adminId, note]
    );

    if (updated.rows[0]) return updated.rows[0];

    const existing = await pool.query<{ status: string }>("SELECT status FROM reports WHERE id = $1", [reportId]);
    if (!existing.rows[0]) {
        throw new AppError(404, "Report not found", "NOT_FOUND");
    }
    throw new AppError(409, `This report is already ${existing.rows[0].status}`, "INVALID_TRANSITION");
}
