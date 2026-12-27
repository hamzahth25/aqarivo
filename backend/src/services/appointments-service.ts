/**
 * Property viewings. A customer requests one; the owner confirms, rejects or completes it; both can cancel.
 *
 *   pending -> confirmed -> completed
 *      |  \-> rejected
 *      \--------> cancelled  (also from confirmed)
 */
import { pool } from "../config/database";
import { sendToUser } from "../realtime/socket";
import { AppError } from "../utils/apiResponse";
import { inTransaction } from "../utils/transaction";
import type { AppointmentInput, AppointmentStatus } from "../validators/appointments-validator";
import { notify } from "./notifications-service";
import { getContactableProperty } from "./properties.service";

/** The user's viewings, as the customer or as the owner of the listing. */
export async function listAppointments(userId: number) {
    const { rows } = await pool.query(
        `SELECT a.id, a.property_id, a.starts_at, a.ends_at, a.status, a.note, a.created_at,
                p.title, c.name_en AS city_name_en, c.name_ar AS city_name_ar,
                p.owner_id = $1 AS is_owner, other.full_name AS other_name
           FROM appointments a
           JOIN properties p ON p.id = a.property_id
           JOIN cities c ON c.id = p.city_id
           JOIN users other ON other.id = CASE WHEN p.owner_id = $1 THEN a.customer_id ELSE p.owner_id END
          WHERE a.customer_id = $1 OR p.owner_id = $1
          ORDER BY a.starts_at DESC, a.id DESC
          LIMIT 200`,
        [userId]
    );
    return rows;
}

function announce(userId: number) {
    sendToUser(userId, "appointment");
    sendToUser(userId, "notification");
}

export async function requestAppointment(customerId: number, input: AppointmentInput) {
    const listing = await getContactableProperty(input.property_id, customerId);

    const appointment = await inTransaction(async (client) => {
        // Two identical requests take turns here, so the second one sees the first
        await client.query("SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE", [customerId]);
        const open = await client.query(
            `SELECT 1 FROM appointments
              WHERE customer_id = $1 AND property_id = $2 AND status IN ('pending', 'confirmed') AND ends_at > now()`,
            [customerId, listing.id]
        );
        if (open.rowCount) {
            throw new AppError(409, "You already have an open viewing request for this property", "ALREADY_REQUESTED");
        }

        const { rows } = await client.query(
            `INSERT INTO appointments (property_id, customer_id, starts_at, ends_at, note)
             VALUES ($1, $2, $3::timestamptz, $3::timestamptz + interval '30 minutes', $4)
          RETURNING id, property_id, starts_at, ends_at, status, note, created_at`,
            [listing.id, customerId, input.starts_at, input.note || null]
        );
        await notify(client, listing.owner_id, {
            type: "appointment",
            title: "Viewing requested",
            body: listing.title,
            payload: { appointmentId: rows[0].id, propertyId: listing.id },
        });
        return rows[0];
    });

    announce(listing.owner_id);
    return appointment;
}

interface LockedAppointment {
    status: string;
    property_id: number;
    customer_id: number;
    owner_id: number;
    title: string;
    is_public: boolean;
    has_started: boolean;
    has_ended: boolean;
}

function canChange(current: LockedAppointment, next: AppointmentStatus) {
    switch (next) {
        case "confirmed":
            return current.status === "pending" && current.is_public && !current.has_started;
        case "rejected":
            return current.status === "pending";
        case "cancelled":
            return ["pending", "confirmed"].includes(current.status) && !current.has_ended;
        case "completed":
            return current.status === "confirmed" && current.has_ended;
    }
}

export async function changeStatus(userId: number, id: number, status: AppointmentStatus) {
    const recipient = await inTransaction(async (client) => {
        // Only the customer who booked and the owner of the listing can find the appointment
        const { rows } = await client.query<LockedAppointment>(
            `SELECT a.status, a.property_id, a.customer_id, p.owner_id, p.title,
                    p.status = 'approved' AND p.availability = 'available' AS is_public,
                    a.starts_at <= now() AS has_started, a.ends_at <= now() AS has_ended
               FROM appointments a JOIN properties p ON p.id = a.property_id
              WHERE a.id = $1 AND $2 IN (a.customer_id, p.owner_id)
                FOR UPDATE OF a`,
            [id, userId]
        );
        const current = rows[0];
        if (!current) throw new AppError(404, "Appointment not found", "NOT_FOUND");

        const isOwner = current.owner_id === userId;
        if (!isOwner && status !== "cancelled") {
            throw new AppError(403, "Only the owner can do this", "FORBIDDEN");
        }
        if (!canChange(current, status)) {
            throw new AppError(409, "This viewing can no longer be changed that way", "INVALID_TRANSITION");
        }

        try {
            await client.query("UPDATE appointments SET status = $2 WHERE id = $1", [id, status]);
        } catch (error) {
            // The database refuses two confirmed viewings of one property at the same time
            if ((error as { code?: string }).code === "23P01") {
                throw new AppError(409, "Another viewing is confirmed at this time", "TIME_TAKEN");
            }
            throw error;
        }

        const other = isOwner ? current.customer_id : current.owner_id;
        await notify(client, other, {
            type: "appointment",
            title: `Viewing ${status}`,
            body: current.title,
            payload: { appointmentId: id, propertyId: current.property_id },
        });
        return other;
    });

    announce(recipient);
}
