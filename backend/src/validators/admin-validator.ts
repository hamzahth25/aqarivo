import { z } from "zod";

import { MODERATION_ACTIONS } from "../services/admin-service";

// PostgreSQL INTEGER is 32-bit; reject larger ids before they reach the driver.
export const idParams = z.object({
    id: z.coerce.number().int().positive().max(2_147_483_647),
});

const pagination = {
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
};

const search = z.string().trim().min(1).max(100).optional();

export const listUsersQuery = z.object({
    ...pagination,
    role: z.enum(["customer", "owner", "admin"]).optional(),
    status: z.enum(["active", "suspended"]).optional(),
    q: search,
});

export const updateUserStatusBody = z.object({
    status: z.enum(["active", "suspended"]),
});

export const listPropertiesQuery = z.object({
    ...pagination,
    status: z
        .enum(["draft", "pending", "approved", "rejected", "archived"])
        .default("pending"),
    verified: z
        .enum(["true", "false"])
        .transform((value) => value === "true")
        .optional(),
    q: search,
});

export const moderationBody = z.object({
    action: z.enum(MODERATION_ACTIONS),
    note: z.string().trim().max(1000).optional(),
});
