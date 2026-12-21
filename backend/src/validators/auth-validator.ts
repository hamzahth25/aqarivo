import { z } from "zod";

export const registerSchema = z.object({
    full_name: z.string().trim().min(3).max(120),

    email: z.string().trim().email().max(254),

    password: z.string().min(10),

    role: z.enum(["customer", "owner"]),
});

export const loginSchema = z.object({
    email: z.string().trim().email().max(254),

    password: z.string().min(10),
});