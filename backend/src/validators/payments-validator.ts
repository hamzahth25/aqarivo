import { z } from "zod";

// strict(): an `amount` or `price` sent by the browser is an error, never a hint. The server reads the plan.
export const checkoutBody = z.object({
    planId: z.number().int().positive().max(2_147_483_647),
}).strict();

export const listPaymentsQuery = z.object({
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
});
