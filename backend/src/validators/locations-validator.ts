import { z } from "zod";

const id = z.coerce.number().int().positive().max(2_147_483_647);

export const idParams = z.object({ id });

const nameEn = z.string().trim().min(1).max(100);
// The Arabic name must contain Arabic letters so the two languages are not mixed up.
const nameAr = z.string().trim().min(1).max(100).regex(/[\u0600-\u06FF]/, "Must contain Arabic letters");

export const createCountryBody = z.object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Must be 2 letters (ISO country code)"),
    nameEn,
    nameAr,
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Must be 3 letters (ISO currency code)"),
});

export const updateCountryBody = createCountryBody.partial().refine((b) => Object.keys(b).length > 0, "Send at least one field");

export const createCityBody = z.object({ countryId: id, nameEn, nameAr });

// A city cannot move to another country: its properties would silently change country.
export const updateCityBody = z.object({ nameEn, nameAr }).partial().refine((b) => Object.keys(b).length > 0, "Send at least one field");

export const listCitiesQuery = z.object({ countryId: id.optional() });
