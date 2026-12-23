import { pool } from "../config/database";

export interface PropertyType {
    id: number;
    slug: string;
    name_en: string;
    name_ar: string;
}

export interface Amenity {
    id: number;
    slug: string;
    name_en: string;
    name_ar: string;
}

// Retrieve supported property categories
export const findAllPropertyTypes = async () => {
    const result = await pool.query<PropertyType>(
        `SELECT id, slug, name_en, name_ar
         FROM property_types
         ORDER BY name_en ASC, id ASC`
    );

    return result.rows;
};

// Retrieve supported property amenities
export const findAllAmenities = async () => {
    const result = await pool.query<Amenity>(
        `SELECT id, slug, name_en, name_ar
         FROM amenities
         ORDER BY name_en ASC, id ASC`
    );

    return result.rows;
};