import { z } from "zod";

/** The periods the charts offer. */
export const PERIOD_DAYS = [7, 30, 90] as const;

export const ownerAnalyticsQuery = z.object({
    days: z.coerce.number().int().refine((d) => (PERIOD_DAYS as readonly number[]).includes(d), "Use 7, 30 or 90").default(30),
    // snake_case, as agreed for new query names
    property_id: z.coerce.number().int().positive().max(2_147_483_647).optional(),
});
