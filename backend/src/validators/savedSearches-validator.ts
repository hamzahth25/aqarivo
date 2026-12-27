import { z } from "zod";

import { discoverySchema } from "./discovery.validator";

export const savedSearchSchema = z.strictObject({
    name: z.string().trim().min(1).max(100),
    // The filters keep their form in the URL, so opening a saved search is a normal link
    filters: z.record(z.string(), z.string())
        .refine((filters) => discoverySchema.safeParse(filters).success, "Invalid search filters"),
});

export const searchAlertsSchema = z.strictObject({ alerts_enabled: z.boolean() });
