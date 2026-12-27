import { z } from "zod";

const nameEn = z.string().trim().min(1).max(80);
const nameAr = z.string().trim().min(1).max(80).regex(/[\u0600-\u06FF]/, "Must contain Arabic letters");
const slug = z.string().trim().toLowerCase().min(1).max(50)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single dashes");

/** The slug is optional on create: it is built from the English name. */
export const createLookupBody = z.object({ nameEn, nameAr, slug: slug.optional() });

export const updateLookupBody = z.object({ nameEn, nameAr, slug }).partial().refine((b) => Object.keys(b).length > 0, "Send at least one field");

export function slugFromName(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);
}
