/** Customers' saved properties. */
import { pool } from "../config/database";
import { findPublicCards } from "../repositories/discovery.repository";
import { getContactableProperty } from "./properties.service";

/** Listings that are no longer public are left out, and come back if they are published again. */
export async function listFavorites(userId: number) {
    const ids = await listFavoriteIds(userId);
    const cards = await findPublicCards(ids);
    // Newest saved first
    return ids.flatMap((id) => cards.find((card) => card.id === id) ?? []);
}

export async function listFavoriteIds(userId: number) {
    const { rows } = await pool.query<{ property_id: number }>(
        `SELECT property_id FROM favorites WHERE user_id = $1 ORDER BY created_at DESC, property_id DESC`, [userId]
    );
    return rows.map((row) => row.property_id);
}

export async function addFavorite(userId: number, propertyId: number) {
    await getContactableProperty(propertyId, userId); // 404 when the listing is not public
    await pool.query(
        `INSERT INTO favorites (user_id, property_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, propertyId]
    );
}

export async function removeFavorite(userId: number, propertyId: number) {
    await pool.query(`DELETE FROM favorites WHERE user_id = $1 AND property_id = $2`, [userId, propertyId]);
}
