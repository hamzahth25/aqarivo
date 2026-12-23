/** Property types and amenities (AQR-56). Both lookups have the same shape, so they share the code. */
import { pool } from "../config/database";
import { AppError, translateDbError } from "../utils/apiResponse";
import { slugFromName } from "../validators/propertyTypes-validator";

// Table names come from this fixed list, never from the request.
const LOOKUPS = {
    propertyTypes: {
        table: "property_types", label: "Property type",
        usage: "SELECT count(*)::int FROM properties WHERE property_type_id = property_types.id",
        inUse: "This property type is used by properties. Move them to another type first.",
    },
    amenities: {
        table: "amenities", label: "Amenity",
        usage: "SELECT count(*)::int FROM property_amenities WHERE amenity_id = amenities.id",
        inUse: "This amenity is used by properties. Remove it from them first.",
    },
} as const;

export type LookupKind = keyof typeof LOOKUPS;
interface LookupFields { slug?: string; nameEn?: string; nameAr?: string }

const COLUMNS = "id, slug, name_en, name_ar";

export async function listLookup(kind: LookupKind, withUsage: boolean) {
    const l = LOOKUPS[kind];
    const usage = withUsage ? `, (${l.usage}) AS usage_count` : "";
    const { rows } = await pool.query(`SELECT ${COLUMNS}${usage} FROM ${l.table} ORDER BY name_en`);
    return rows;
}

export async function createLookup(kind: LookupKind, f: Required<Omit<LookupFields, "slug">> & { slug?: string }) {
    const l = LOOKUPS[kind];
    const slug = f.slug ?? slugFromName(f.nameEn);
    if (!slug) throw new AppError(400, "Could not build a slug from the English name; send one", "INVALID_SLUG");
    await assertFree(kind, slug, f.nameEn);
    try {
        const { rows } = await pool.query(
            `INSERT INTO ${l.table} (slug, name_en, name_ar) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
            [slug, f.nameEn, f.nameAr]
        );
        return rows[0];
    } catch (error) {
        return translateDbError(error, `${l.label} with this slug or name already exists`, l.inUse);
    }
}

export async function updateLookup(kind: LookupKind, id: number, f: LookupFields) {
    const l = LOOKUPS[kind];
    await assertFree(kind, f.slug, f.nameEn, id);
    try {
        const { rows } = await pool.query(
            `UPDATE ${l.table} SET slug = COALESCE($2, slug), name_en = COALESCE($3, name_en), name_ar = COALESCE($4, name_ar)
              WHERE id = $1 RETURNING ${COLUMNS}`,
            [id, f.slug ?? null, f.nameEn ?? null, f.nameAr ?? null]
        );
        if (!rows[0]) throw new AppError(404, `${l.label} not found`, "NOT_FOUND");
        return rows[0];
    } catch (error) {
        if (error instanceof AppError) throw error;
        return translateDbError(error, `${l.label} with this slug or name already exists`, l.inUse);
    }
}

export async function deleteLookup(kind: LookupKind, id: number) {
    const l = LOOKUPS[kind];
    try {
        const { rowCount } = await pool.query(`DELETE FROM ${l.table} WHERE id = $1`, [id]);
        if (!rowCount) throw new AppError(404, `${l.label} not found`, "NOT_FOUND");
    } catch (error) {
        if (error instanceof AppError) throw error;
        translateDbError(error, "", l.inUse);
    }
}

// Unique keys are case-sensitive in the table; compare names without case here.
async function assertFree(kind: LookupKind, slug?: string, nameEn?: string, exceptId = 0) {
    const l = LOOKUPS[kind];
    const { rowCount } = await pool.query(
        `SELECT 1 FROM ${l.table} WHERE id <> $1 AND (slug = $2 OR lower(name_en) = lower($3))`,
        [exceptId, slug ?? null, nameEn ?? null]
    );
    if (rowCount) throw new AppError(409, `${l.label} with this slug or name already exists`, "DUPLICATE");
}
