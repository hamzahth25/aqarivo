
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "../config/env";

// Generate a signed CSRF token bound to the access token
export const generateCsrfToken = (accessToken: string): string => {
    const nonce = randomBytes(32).toString("hex");

    const signature = createHmac("sha256", env.CSRF_SECRET)
        .update(`${accessToken}.${nonce}`)
        .digest("hex");

    return `${nonce}.${signature}`;
};

// Verify the CSRF token using the access token
export const verifyCsrfToken = (
    csrfToken: string,
    accessToken: string
): boolean => {
    const parts = csrfToken.split(".");

    if (parts.length !== 2) {
        return false;
    }

    const [nonce, receivedSignature] = parts;

    if (!/^[a-f0-9]{64}$/.test(nonce) ||
        !/^[a-f0-9]{64}$/.test(receivedSignature)) {
        return false;
    }

    const expectedSignature = createHmac("sha256", env.CSRF_SECRET)
        .update(`${accessToken}.${nonce}`)
        .digest("hex");

    return timingSafeEqual(
        Buffer.from(receivedSignature, "hex"),
        Buffer.from(expectedSignature, "hex")
    );
};
