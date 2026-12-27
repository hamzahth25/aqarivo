/** Countries and cities (AQR-56). */
import { pool } from "../config/database";
import { AppError, translateDbError } from "../utils/apiResponse";

interface CountryFields { code: string; nameEn: string; nameAr: string; currency: string }

const COUNTRY_COLUMNS = "id, code, name_en, name_ar, currency";
const CITY_COLUMNS = "id, country_id, name_en, name_ar";

/** withUsage adds how many records depend on the row, so the admin screen can disable Delete. */
export async function listCountries(withUsage: boolean) {
    const usage = withUsage ? ", (SELECT count(*)::int FROM cities WHERE country_id = countries.id) AS usage_count" : "";
    const { rows } = await pool.query(`SELECT ${COUNTRY_COLUMNS}${usage} FROM countries ORDER BY name_en`);
    return rows;
}

export async function listCities(countryId: number | undefined, withUsage: boolean) {
    const usage = withUsage ? ", (SELECT count(*)::int FROM properties WHERE city_id = cities.id) AS usage_count" : "";
    const { rows } = await pool.query(
        `SELECT ${CITY_COLUMNS}${usage} FROM cities WHERE ($1::int IS NULL OR country_id = $1) ORDER BY name_en`,
        [countryId ?? null]
    );
    return rows;
}

export async function createCountry(f: CountryFields) {
    await assertCountryFree(f);
    try {
        const { rows } = await pool.query(
            `INSERT INTO countries (code, name_en, name_ar, currency) VALUES ($1, $2, $3, $4) RETURNING ${COUNTRY_COLUMNS}`,
            [f.code, f.nameEn, f.nameAr, f.currency]
        );
        return rows[0];
    } catch (error) {
        return translateDbError(error, "A country with this code or name already exists", "Country is in use");
    }
}

export async function updateCountry(id: number, f: Partial<CountryFields>) {
    await assertCountryFree(f, id);
    try {
        const { rows } = await pool.query(
            `UPDATE countries SET code = COALESCE($2, code), name_en = COALESCE($3, name_en),
                    name_ar = COALESCE($4, name_ar), currency = COALESCE($5, currency)
              WHERE id = $1 RETURNING ${COUNTRY_COLUMNS}`,
            [id, f.code ?? null, f.nameEn ?? null, f.nameAr ?? null, f.currency ?? null]
        );
        return rows[0] ?? notFound("Country");
    } catch (error) {
        return translateDbError(error, "A country with this code or name already exists", "Country is in use");
    }
}

export async function deleteCountry(id: number) {
    try {
        const { rowCount } = await pool.query("DELETE FROM countries WHERE id = $1", [id]);
        if (!rowCount) notFound("Country");
    } catch (error) {
        translateDbError(error, "", "This country still has cities. Remove or move them first.");
    }
}

export async function createCity(countryId: number, nameEn: string, nameAr: string) {
    const country = await pool.query("SELECT 1 FROM countries WHERE id = $1", [countryId]);
    if (!country.rowCount) throw new AppError(400, "Country does not exist", "UNKNOWN_COUNTRY");
    await assertCityFree(countryId, nameEn, nameAr);
    try {
        const { rows } = await pool.query(
            `INSERT INTO cities (country_id, name_en, name_ar) VALUES ($1, $2, $3) RETURNING ${CITY_COLUMNS}`,
            [countryId, nameEn, nameAr]
        );
        return rows[0];
    } catch (error) {
        return translateDbError(error, "This country already has a city with this name", "City is in use");
    }
}

export async function updateCity(id: number, f: { nameEn?: string; nameAr?: string }) {
    const current = await pool.query<{ country_id: number }>("SELECT country_id FROM cities WHERE id = $1", [id]);
    if (!current.rows[0]) notFound("City");
    await assertCityFree(current.rows[0].country_id, f.nameEn, f.nameAr, id);
    try {
        const { rows } = await pool.query(
            `UPDATE cities SET name_en = COALESCE($2, name_en), name_ar = COALESCE($3, name_ar)
              WHERE id = $1 RETURNING ${CITY_COLUMNS}`,
            [id, f.nameEn ?? null, f.nameAr ?? null]
        );
        return rows[0] ?? notFound("City");
    } catch (error) {
        return translateDbError(error, "This country already has a city with this name", "City is in use");
    }
}

export async function deleteCity(id: number) {
    try {
        const { rowCount } = await pool.query("DELETE FROM cities WHERE id = $1", [id]);
        if (!rowCount) notFound("City");
    } catch (error) {
        translateDbError(error, "", "This city has properties. Archive or move them first.");
    }
}

function notFound(what: string): never {
    throw new AppError(404, `${what} not found`, "NOT_FOUND");
}

// The table's unique keys are case-sensitive; "dubai" and "Dubai" must count as the same name.
async function assertCountryFree(f: Partial<CountryFields>, exceptId = 0) {
    const { rowCount } = await pool.query(
        `SELECT 1 FROM countries WHERE id <> $1 AND (code = $2 OR lower(name_en) = lower($3))`,
        [exceptId, f.code ?? null, f.nameEn ?? null]
    );
    if (rowCount) throw new AppError(409, "A country with this code or name already exists", "DUPLICATE");
}

async function assertCityFree(countryId: number, nameEn?: string, nameAr?: string, exceptId = 0) {
    const { rowCount } = await pool.query(
        `SELECT 1 FROM cities WHERE id <> $1 AND country_id = $2 AND (lower(name_en) = lower($3) OR name_ar = $4)`,
        [exceptId, countryId, nameEn ?? null, nameAr ?? null]
    );
    if (rowCount) throw new AppError(409, "This country already has a city with this name", "DUPLICATE");
}
