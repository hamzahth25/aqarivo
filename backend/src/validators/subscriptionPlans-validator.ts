import { z } from "zod";

export const planIdParams = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });

const nameEn = z.string().trim().min(1).max(80);
const nameAr = z.string().trim().min(1).max(80).regex(/[\u0600-\u06FF]/, "Must contain Arabic letters");
const price = z.number().min(0).max(100_000).multipleOf(0.01);
const durationDays = z.number().int().min(1).max(3650);
const listingLimit = z.number().int().min(1).max(100_000);
const featuredLimit = z.number().int().min(0).max(100_000);

export const createPlanBody = z.object({
    code: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_-]{1,39}$/, "Use 2-40 lowercase letters, numbers, dashes or underscores, starting with a letter"),
    nameEn,
    nameAr,
    price,
    durationDays,
    listingLimit,
    featuredLimit,
    isActive: z.boolean().default(true),
});

// The code never changes: subscriptions and payments refer to it.
export const updatePlanBody = z
    .object({ nameEn, nameAr, price, durationDays, listingLimit, featuredLimit, isActive: z.boolean() })
    .partial()
    .refine((b) => Object.keys(b).length > 0, "Send at least one field");
