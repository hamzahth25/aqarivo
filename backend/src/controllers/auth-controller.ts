
import type { Request, Response, NextFunction } from "express";

import { registerUser, loginUser } from "../services/auth-service";
import { env } from "../config/env";
import { generateCsrfToken } from "../utils/csrf";
import { pool } from "../config/database";

function jwtDurationToMilliseconds(duration: string): number {
    const match = /^(\d+)(ms|s|m|h|d)$/.exec(duration.trim());
    if (!match) {
        return 15 * 60 * 1000;
    }

    const value = Number(match[1]);
    const unit = match[2];
    const multipliers: Record<string, number> = {
        ms: 1,
        s: 1000,
        m: 60 * 1000,
        h: 60 * 60 * 1000,
        d: 24 * 60 * 60 * 1000,
    };
    return value * multipliers[unit];
}

const TOKEN_COOKIE_MAX_AGE = jwtDurationToMilliseconds(env.JWT_EXPIRES_IN);
const TOKEN_COOKIE_OPTIONS = {
    path: "/",
    secure: env.NODE_ENV === "production",
    sameSite: env.NODE_ENV === "production" ? "none" as const : "lax" as const,
};

const ACCESS_TOKEN_COOKIE_OPTIONS = {
    ...TOKEN_COOKIE_OPTIONS,
    httpOnly: true,
    maxAge: TOKEN_COOKIE_MAX_AGE,
};

const CSRF_COOKIE_OPTIONS = {
    ...TOKEN_COOKIE_OPTIONS,
    httpOnly: false,
    maxAge: TOKEN_COOKIE_MAX_AGE,
};

// Register a new user
export const registerController = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        // Extract registration data from the request body
        const { full_name, email, password, role } = req.body;

        // Call the service to create a new user in the database
        const user = await registerUser(
            full_name,
            email,
            password,
            role
        );

        // Return 201 Created when registration is successful
        res.status(201).json({
            success: true,
            message: "User registered successfully",
            data: user,
        });

    } catch (error) {
        // Pass the error to the centralized error handler
        next(error);
    }
};


// Login an existing user
export const loginController = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        // Extract email and password from the request body
        const { email, password } = req.body;

        // Verify credentials and generate an access token
        const result = await loginUser(email, password);

        // Keep the JWT HttpOnly; JavaScript only needs access to the CSRF token.
        res.cookie("accessToken", result.accessToken, ACCESS_TOKEN_COOKIE_OPTIONS);
        const csrfToken = generateCsrfToken(result.accessToken);
        res.cookie("csrfToken", csrfToken, CSRF_COOKIE_OPTIONS);

        // Return successful login response without exposing the token
        res.status(200).json({
            success: true,
            message: "Login successful",
            data: result.user,
        });

    } catch (error) {
        // Pass the error to the centralized error handler
        next(error);
    }
};


// Logout the current user
export const logoutController = (
    _req: Request,
    res: Response
) => {
    // Use the same path and security attributes as login when clearing cookies.
    res.clearCookie("accessToken", {
        ...TOKEN_COOKIE_OPTIONS,
        httpOnly: true,
    });
    res.clearCookie("csrfToken", {
        ...TOKEN_COOKIE_OPTIONS,
        httpOnly: false,
    });

    // Return successful logout response
    res.status(200).json({
        success: true,
        message: "Logout successful",
    });
};



// Get the currently authenticated user
export const meController = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        // Ensure the user is authenticated
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
                code: "UNAUTHORIZED",
            });
        }

        // Fetch the latest user information from the database
        const result = await pool.query(
            `SELECT id, full_name, email, phone, avatar_url, business_name,
                    role, status, created_at, updated_at
             FROM users
             WHERE id = $1`,
            [req.user.id]
        );

        const user = result.rows[0];

        // Check whether the user exists
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User not found",
                code: "USER_NOT_FOUND",
            });
        }

        // Prevent suspended users from accessing their account
        if (user.status !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your account is suspended",
                code: "ACCOUNT_SUSPENDED",
            });
        }

        return res.status(200).json({
            success: true,
            data: user,
        });

    } catch (error) {
        next(error);
    }
};
