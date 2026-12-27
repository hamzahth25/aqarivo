import { rateLimit } from "express-rate-limit";
// Limit repeated login attempts to protect against brute-force attacks.
export const loginRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes

    limit: 5, // Maximum 5 FAILED login attempts per IP
    skipSuccessfulRequests: true, // signing in correctly never uses up the allowance

    standardHeaders: "draft-8",
    legacyHeaders: false,

    message: {
        success: false,
        message: "Too many login attempts. Please try again later.",
        code: "TOO_MANY_LOGIN_ATTEMPTS",
    },
});