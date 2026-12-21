
import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
    NODE_ENV: z
        .enum(["development", "test", "production"])
        .default("development"),

    PORT: z.coerce.number().int().min(1).max(65535),

    FRONTEND_ORIGIN: z.string().url(),

    DB_HOST: z.string().min(1),
    DB_PORT: z.coerce.number().int().min(1).max(65535),

    POSTGRES_DB: z.string().min(1),
    POSTGRES_USER: z.string().min(1),
    POSTGRES_PASSWORD: z.string().min(1),

    JWT_SECRET: z.string().min(32),
    // Secret used to protect CSRF tokens
    CSRF_SECRET: z.string().min(32),

    JWT_EXPIRES_IN: z.string().default("15m"),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
    const fields = result.error.issues.map(
        (issue) => issue.path.join(".")
    );

    throw new Error(
        `Invalid environment variables: ${fields.join(", ")}`
    );
}

export const env = result.data;
