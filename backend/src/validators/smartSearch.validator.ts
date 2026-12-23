import { z } from "zod";

const count = z.number().int().min(0).max(32767).nullish();
const amount = z.number().min(0).max(1e12).nullish();

// The only answer accepted from the AI. Unknown fields are refused.
export const aiAnswerSchema = z.strictObject({
    keywords: z.string().trim().max(120).nullish(),
    country: z.string().max(2).nullish(),
    city: z.string().max(100).nullish(),
    property_type: z.string().max(50).nullish(),
    amenities: z.array(z.string().max(50)).max(20).nullish(),
    listing_type: z.enum(["sale", "rent"]).nullish(),
    rent_period: z.enum(["monthly", "yearly"]).nullish(),
    currency: z.string().regex(/^[A-Z]{3}$/).nullish(),
    min_price: amount,
    max_price: amount,
    min_area: amount,
    max_area: amount,
    min_bedrooms: count,
    max_bedrooms: count,
    min_bathrooms: count,
    max_bathrooms: count
});

export type AiAnswer = z.infer<typeof aiAnswerSchema>;
