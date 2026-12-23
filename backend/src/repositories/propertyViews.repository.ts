import { pool } from "../config/database";
import { PUBLIC_LISTING } from "./propertyVisibility";

// Save one view. Returns false when nothing is saved: the listing is not
// public, or the visitor is its owner. Guests are saved without a user ID.
export const insertPropertyView = async (
    propertyId: number,
    userId?: number
) => {
    const result = await pool.query(
        `INSERT INTO property_views (property_id, user_id)
         SELECT p.id, $2::integer
         FROM properties p
         JOIN users u ON u.id = p.owner_id
         WHERE p.id = $1
           AND p.owner_id IS DISTINCT FROM $2::integer
           AND ${PUBLIC_LISTING}`,
        [propertyId, userId ?? null]
    );

    return result.rowCount === 1;
};
