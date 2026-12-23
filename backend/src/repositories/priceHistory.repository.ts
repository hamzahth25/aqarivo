import { pool } from "../config/database";
import { PUBLIC_LISTING } from "./propertyVisibility";

// Returns null when the property does not exist or the reader may not see it
export const findPriceHistory = async (
    propertyId: number,
    ownerId?: number
) => {
    const isOwner = ownerId !== undefined;

    const result = await pool.query(
        `SELECT h.price, h.currency, h.listing_type, h.rent_period, h.changed_at
         FROM properties p
         JOIN users u ON u.id = p.owner_id
         LEFT JOIN property_price_history h ON h.property_id = p.id
         WHERE p.id = $1
           AND ${isOwner ? "p.owner_id = $2" : PUBLIC_LISTING}
         ORDER BY h.changed_at, h.id`,
        isOwner ? [propertyId, ownerId] : [propertyId]
    );

    if (result.rows.length === 0) return null;

    // LEFT JOIN gives one empty row when a property has no history
    return result.rows.filter(row => row.changed_at !== null);
};
