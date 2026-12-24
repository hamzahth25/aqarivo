import { z } from "zod";

/** The longest a single promotion can run. It can never outlast the owner's subscription either. */
export const MAX_FEATURED_DAYS = 30;

const id = z.number().int().positive().max(2_147_483_647);

// strict(): the end date is worked out by the server from `days`, never sent by the browser.
export const featureBody = z.object({
    propertyId: id,
    days: z.number().int().min(1).max(MAX_FEATURED_DAYS),
}).strict();

export const propertyIdParams = z.object({
    propertyId: z.coerce.number().int().positive().max(2_147_483_647),
});

export const listFeaturedQuery = z.object({
    limit: z.coerce.number().int().min(1).max(50).default(12),
});
