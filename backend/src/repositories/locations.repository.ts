import { pool } from "../config/database";

export interface Country {
    id: number;
    code: string;
    name_en: string;
    name_ar: string;
    currency: string;
}

export interface City {
    id: number;
    country_id: number;
    name_en: string;
    name_ar: string;
}

// Retrieve countries in alphabetical order
export const findAllCountries = async () => {
    const result = await pool.query<Country>(
        `SELECT id, code, name_en, name_ar, currency
         FROM countries
         ORDER BY name_en ASC, id ASC`
    );

    return result.rows;
};

// Retrieve all cities or filter by country
export const findCities = async (countryId?: number) => {
    const result = await pool.query<City>(
        `SELECT id, country_id, name_en, name_ar
         FROM cities
         WHERE ($1::integer IS NULL OR country_id = $1)
         ORDER BY name_en ASC, id ASC`,
        [countryId ?? null]
    );

    return result.rows;
};