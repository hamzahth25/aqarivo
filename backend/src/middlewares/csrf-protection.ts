
import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env";
import { verifyCsrfToken } from "../utils/csrf";

// Protect requests that can modify server data
export const csrfProtection = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    // Allow safe HTTP methods without CSRF validation
    const safeMethods = ["GET", "HEAD", "OPTIONS"];

    if (safeMethods.includes(req.method)) {
        return next();
    }

    // Bearer-token API clients are not vulnerable to cookie CSRF attacks.
    if (req.headers.authorization?.startsWith("Bearer ")) {
        return next();
    }

    // Read the CSRF token from the cookie and request header
    const csrfCookie = req.cookies?.csrfToken;
    const csrfHeader = req.get("X-CSRF-Token");

    // Read the access token from the HttpOnly cookie
    const accessToken = req.cookies?.accessToken;

    // Reject requests with missing tokens
    if (
        typeof csrfCookie !== "string" ||
        typeof csrfHeader !== "string" ||
        typeof accessToken !== "string"
    ) {
        const missingValues = {
            accessTokenCookieMissing: typeof accessToken !== "string",
            csrfTokenCookieMissing: typeof csrfCookie !== "string",
            csrfHeaderMissing: typeof csrfHeader !== "string",
        };
        const response = {
            success: false,
            message: "CSRF validation failed",
            code: "CSRF_TOKEN_MISSING",
        };

        if (env.NODE_ENV === "development") {
            console.warn("CSRF validation rejected request:", missingValues);
            return res.status(403).json({
                ...response,
                diagnostics: missingValues,
            });
        }

        return res.status(403).json(response);
    }

    // Ensure the cookie token matches the header token
    if (csrfCookie !== csrfHeader) {
        return res.status(403).json({
            success: false,
            message: "CSRF validation failed",
            code: "CSRF_TOKEN_MISMATCH",
        });
    }

    // Verify the CSRF token signature
    if (!verifyCsrfToken(csrfHeader, accessToken)) {
        return res.status(403).json({
            success: false,
            message: "CSRF validation failed",
            code: "CSRF_TOKEN_INVALID",
        });
    }

    // Continue if CSRF validation succeeds
    next();
};

/**
 * For the few public endpoints that guests may also use. CSRF protects a signed-in session;
 * a request without the session cookie has none, so there is nothing to protect.
 */
export const csrfForSignedIn: typeof csrfProtection = (req, res, next) =>
    req.cookies?.accessToken ? csrfProtection(req, res, next) : next();
