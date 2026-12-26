import "dotenv/config";
import { z } from "zod";

/** A blank line such as `STRIPE_SECRET_KEY=` in .env counts as not set. */
const emptyToUndefined = <T extends z.ZodType>(schema: T) =>
    z.preprocess((value) => (value === "" ? undefined : value), schema);

const envSchema = z.object({
    NODE_ENV: z
        .enum(["development", "test", "production"])
        .default("development"),

    PORT: z.coerce.number().int().min(1).max(65535),

    FRONTEND_ORIGIN: z.string().url(),

    // Deployment (AQR-67): folder of the built frontend. When set, this server serves the website too.
    FRONTEND_DIST: emptyToUndefined(z.string().optional()),

    DB_HOST: z.string().min(1),
    DB_PORT: z.coerce.number().int().min(1).max(65535),

    POSTGRES_DB: z.string().min(1),
    POSTGRES_USER: z.string().min(1),
    POSTGRES_PASSWORD: z.string().min(1),

    JWT_SECRET: z.string().min(32),
    JWT_EXPIRES_IN: z.string().default("15m"),
    CSRF_SECRET: z.string().min(32),

    // Stripe test mode (AQR-61). Optional so the rest of the API runs without them;
    // checkout and the webhook answer 503 until both are set. Live keys are refused.
    STRIPE_SECRET_KEY: emptyToUndefined(z.string().startsWith("sk_test_", "Use a Stripe TEST key (sk_test_...)").optional()),
    STRIPE_WEBHOOK_SECRET: emptyToUndefined(z.string().startsWith("whsec_").optional()),
});

const result = envSchema.safeParse({
    ...process.env,
    // Render tells a service its own public address; on one service that is also the frontend's.
    FRONTEND_ORIGIN: process.env.FRONTEND_ORIGIN || process.env.RENDER_EXTERNAL_URL,
});

if (!result.success) {
    const fields = result.error.issues.map(
        (issue) => issue.path.join(".")
    );

    throw new Error(
        `Invalid environment variables: ${fields.join(", ")}`
    );
}

export const env = result.data;