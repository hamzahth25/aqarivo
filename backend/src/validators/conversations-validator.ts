import { z } from "zod";

import { idParamSchema, idSchema } from "./common.validator";

export const startConversationSchema = z.strictObject({ property_id: idSchema });

export const messageSchema = z.strictObject({ body: z.string().trim().min(1).max(4000) });

export const messagesQuery = z.object({
    before: idParamSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
});
