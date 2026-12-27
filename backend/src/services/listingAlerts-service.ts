/**
 * Alerts sent when an admin approves a listing: a changed price for customers who saved it, and a match
 * for saved searches. An edited listing needs approval again, so a new price becomes public at that moment.
 */
import { matchesListing } from "../repositories/discovery.repository";
import type { Db } from "../utils/transaction";
import { discoverySchema } from "../validators/discovery.validator";
import { notify } from "./notifications-service";

interface ApprovedListing {
    id: number;
    title: string;
}

/** Customers whose saved listing changed price since they saved it, or since their last price alert. */
async function alertPriceChange(db: Db, listing: ApprovedListing) {
    const { rows } = await db.query(
        `INSERT INTO notifications (user_id, type, title, body, payload)
         SELECT f.user_id, 'price_change', 'Price changed', p.title || ' · ' || trim_scale(p.price) || ' ' || p.currency,
                jsonb_build_object('propertyId', p.id)
           FROM favorites f JOIN properties p ON p.id = f.property_id
          WHERE p.id = $1
            AND (SELECT max(h.changed_at) FROM property_price_history h WHERE h.property_id = p.id)
                > GREATEST(f.created_at, (
                    SELECT max(n.created_at) FROM notifications n
                     WHERE n.user_id = f.user_id AND n.type = 'price_change' AND n.payload->>'propertyId' = p.id::text))
      RETURNING user_id`,
        [listing.id]
    );
    return rows.map((row) => row.user_id as number);
}

/** Each saved search is tested with the same filters as the marketplace, once per listing. */
async function alertSavedSearches(db: Db, listing: ApprovedListing) {
    const { rows: searches } = await db.query(
        `SELECT s.id, s.user_id, s.name, s.filters
           FROM saved_searches s JOIN users u ON u.id = s.user_id
          WHERE s.alerts_enabled AND u.status = 'active'
            AND NOT EXISTS (
                SELECT 1 FROM notifications n
                 WHERE n.user_id = s.user_id AND n.type = 'saved_search' AND n.payload->>'propertyId' = $1::int::text)
          ORDER BY s.id`,
        [listing.id]
    );

    const notified = new Set<number>();
    for (const search of searches) {
        // Two searches of one customer may match. One alert is enough.
        if (notified.has(search.user_id)) continue;

        const filters = discoverySchema.safeParse(search.filters);
        if (!filters.success || !(await matchesListing(db, filters.data, listing.id))) continue;

        await notify(db, search.user_id, {
            type: "saved_search",
            title: "New match for your saved search",
            body: `${search.name} · ${listing.title}`,
            payload: { propertyId: listing.id },
        });
        notified.add(search.user_id);
    }
    return [...notified];
}

/** Returns the customers who were notified. Call inside the approval's transaction. */
export async function sendListingAlerts(db: Db, listing: ApprovedListing) {
    return [...(await alertPriceChange(db, listing)), ...(await alertSavedSearches(db, listing))];
}
