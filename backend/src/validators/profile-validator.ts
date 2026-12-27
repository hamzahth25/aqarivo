import { z } from "zod";

const nullableTrimmed = (max: number) =>
    z.preprocess(
        (value) => typeof value === "string" && value.trim() === "" ? null : value,
        z.string().trim().max(max).nullable().optional()
    );

export const profileSchema = z.object({
    full_name: z.string().trim().min(3).max(120).optional(),
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()).optional(),
    phone: nullableTrimmed(30),
    business_name: nullableTrimmed(160),
}).strict().refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    { message: "At least one profile field is required" }
);

export const passwordSchema = z.object({
    current_password: z.string().min(1),
    new_password: z.string().min(10),
    confirm_password: z.string().min(10),
}).strict().refine(
    (value) => value.new_password === value.confirm_password,
    { message: "Passwords do not match", path: ["confirm_password"] }
);
