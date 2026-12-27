import { pool } from "../config/database";
import type { DiscoveryQuery, MapQuery } from "../validators/discovery.validator";
import type { Db } from "../utils/transaction";
import { PUBLIC_LISTING } from "./propertyVisibility";

const SORT_ORDERS = {
    newest: "p.created_at DESC",
    oldest: "p.created_at ASC",
    price_asc: "p.price ASC",
    price_desc: "p.price DESC",
    area_asc: "p.area_sqm ASC",
    area_desc: "p.area_sqm DESC"
};

const TABLES = `
    FROM properties p
    JOIN users u ON u.id = p.owner_id
    JOIN cities c ON c.id = p.city_id
    JOIN countries co ON co.id = c.country_id
    JOIN property_types t ON t.id = p.property_type_id`;

const CARD_COLUMNS = `
    p.id, p.title, p.listing_type, p.rent_period, p.price, p.currency,
    p.area_sqm, p.bedrooms, p.bathrooms, p.created_at,
    p.verified_at IS NOT NULL AS is_verified,
    p.city_id, c.name_en AS city_name_en, c.name_ar AS city_name_ar,
    c.country_id, co.name_en AS country_name_en, co.name_ar AS country_name_ar,
    p.property_type_id, t.name_en AS property_type_en, t.name_ar AS property_type_ar,
    cover.image_url AS cover_image_url`;

const COVER_IMAGE = `
    LEFT JOIN property_images cover ON cover.property_id = p.id AND cover.is_cover`;

// Treat common Arabic spellings as equal: أ and ا, ة and ه, ى and ي.
// translate() removes the remaining characters: diacritics and tatweel.
const ARABIC_LETTERS = "أإآٱةى";
const PLAIN_LETTERS = "ااااهي";
const REMOVED_MARKS =
    "\u064b\u064c\u064d\u064e\u064f\u0650\u0651\u0652\u0670\u0640";

const normalize = (sql: string) =>
    `translate(lower(${sql}), '${ARABIC_LETTERS}${REMOVED_MARKS}', '${PLAIN_LETTERS}')`;

const SEARCH_TEXT = normalize(`concat_ws(' ',
    p.title, p.description, p.address,
    c.name_en, c.name_ar, co.name_en, co.name_ar, t.name_en, t.name_ar)`);

const CONNECTING_WORDS = new Set([
    "a", "an", "the", "in", "at", "for", "with", "and",
    "في", "من", "مع", "على", "و"
]);

function getSearchWords(text: string) {
    const words = text.split(/[\s,،]+/).filter(word =>
        word && !CONNECTING_WORDS.has(word.toLowerCase())
    );

    return words.length ? words : [text];
}

export async function supportsCurrency(currency: string) {
    if (currency === "USD" || currency === "EUR") return true;

    const result = await pool.query(
        "SELECT 1 FROM countries WHERE currency = $1 LIMIT 1",
        [currency]
    );

    return result.rowCount === 1;
}

// Turns the filters into SQL conditions. Search, map and saved-search alerts
// share it, so an alert always agrees with the search results.
function buildConditions(
    query: DiscoveryQuery | MapQuery,
    onlyWithCoordinates = false
) {
    const values: (string | number | number[])[] = [];
    const conditions = [PUBLIC_LISTING];

    // Store the value and return its placeholder, such as $3.
    // User input never becomes part of the SQL text.
    function bind(value: string | number | number[]) {
        values.push(value);
        return "$" + values.length;
    }

    function addFilter(expression: string, value?: string | number) {
        if (value !== undefined) conditions.push(`${expression} ${bind(value)}`);
    }

    if (onlyWithCoordinates) {
        conditions.push("p.latitude IS NOT NULL");
    }
    if ("south" in query) {
        addFilter("p.latitude >=", query.south);
        addFilter("p.latitude <=", query.north);
        addFilter("p.longitude >=", query.west);
        addFilter("p.longitude <=", query.east);
    }

    addFilter("c.country_id =", query.country_id);
    addFilter("p.city_id =", query.city_id);
    addFilter("p.property_type_id =", query.property_type_id);
    addFilter("p.listing_type =", query.listing_type);
    addFilter("p.rent_period =", query.rent_period);
    addFilter("p.currency =", query.currency);
    addFilter("p.price >=", query.min_price);
    addFilter("p.price <=", query.max_price);
    addFilter("p.area_sqm >=", query.min_area);
    addFilter("p.area_sqm <=", query.max_area);
    addFilter("p.bedrooms >=", query.min_bedrooms);
    addFilter("p.bedrooms <=", query.max_bedrooms);
    addFilter("p.bathrooms >=", query.min_bathrooms);
    addFilter("p.bathrooms <=", query.max_bathrooms);
    addFilter("(p.verified_at IS NOT NULL) =", query.verified);

    // Every word must appear, but in any order and in any searched field
    if (query.q) {
        for (const word of getSearchWords(query.q)) {
            conditions.push(
                `strpos(${SEARCH_TEXT}, ${normalize(bind(word) + "::text")}) > 0`
            );
        }
    }

    // The property must have all selected amenities, not just one of them
    if (query.amenity_ids) {
        conditions.push(`(
            SELECT count(*) FROM property_amenities pa
            WHERE pa.property_id = p.id
              AND pa.amenity_id = ANY(${bind(query.amenity_ids)}::int[])
        ) = ${bind(query.amenity_ids.length)}`);
    }

    return { where: conditions.join(" AND "), values, bind };
}

// Is this one listing public, and does it match the filters?
export async function matchesListing(db: Db, query: DiscoveryQuery, propertyId: number) {
    const { where, values, bind } = buildConditions(query);
    const result = await db.query(
        `SELECT 1 ${TABLES} WHERE ${where} AND p.id = ${bind(propertyId)}`,
        values
    );

    return result.rowCount === 1;
}

// The cards of these listings, without those that are no longer public
export async function findPublicCards(ids: number[]) {
    const result = await pool.query(
        `SELECT ${CARD_COLUMNS} ${TABLES} ${COVER_IMAGE}
         WHERE ${PUBLIC_LISTING} AND p.id = ANY($1::int[])`,
        [ids]
    );

    return result.rows;
}

export async function findPublicProperties(
    query: DiscoveryQuery | MapQuery,
    onlyWithCoordinates = false
) {
    const { where, values, bind } = buildConditions(query, onlyWithCoordinates);
    const { page, limit, sort } = query;

    const count = await pool.query<{ total: number }>(
        `SELECT count(*)::int AS total ${TABLES} WHERE ${where}`,
        values
    );
    const total = count.rows[0].total;

    const coordinates = onlyWithCoordinates
        ? "p.latitude::float8 AS latitude, p.longitude::float8 AS longitude,"
        : "";

    // Sorting by ID last keeps pages stable when other values are equal
    const properties = await pool.query(
        `SELECT ${coordinates} ${CARD_COLUMNS}
         ${TABLES}
         ${COVER_IMAGE}
         WHERE ${where}
         ORDER BY ${SORT_ORDERS[sort]}, p.id DESC
         LIMIT ${bind(limit)} OFFSET ${bind((page - 1) * limit)}`,
        values
    );

    return {
        items: properties.rows,
        pagination: { page, limit, total, total_pages: Math.ceil(total / limit) }
    };
}

// A promotion counts only while the owner's paid subscription is active
export async function findFeaturedProperties(limit: number) {
    const result = await pool.query(
        `SELECT ${CARD_COLUMNS}
         ${TABLES}
         ${COVER_IMAGE}
         WHERE ${PUBLIC_LISTING}
           AND p.featured_until > NOW()
           AND EXISTS (
                SELECT 1 FROM subscriptions s
                WHERE s.owner_id = p.owner_id
                  AND s.status = 'active'
                  AND s.starts_at <= NOW()
                  AND s.ends_at > NOW()
           )
         ORDER BY p.featured_until DESC, p.id DESC
         LIMIT $1`,
        [limit]
    );

    return result.rows;
}
