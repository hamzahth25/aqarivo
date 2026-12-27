
/**
 * Authentication middleware used by protected routes.
 *
 * Supports JWT tokens from:
 * - Authorization: Bearer <token>
 * - accessToken cookie
 * - token cookie (legacy compatibility)
 *
 * The user is re-read from the database on every request.
 * This ensures role changes and account suspensions take effect immediately.
 */

import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";

import { pool } from "../config/database";
import { env } from "../config/env";
import { AppError } from "../utils/apiResponse";

export type UserRole = "customer" | "owner" | "admin";

export interface AuthUser {
    id: number;
    role: UserRole;
    fullName: string;
    email: string;
}

// Read the JWT from the Authorization header or supported cookies.
function readToken(
    authorization: string | undefined,
    cookieToken: unknown
): string | null {
    if (authorization?.startsWith("Bearer ")) {
        return authorization.slice(7).trim() || null;
    }

    return typeof cookieToken === "string" && cookieToken
        ? cookieToken
        : null;
}

// Verify the token and load the current user from the database.
// Also used by the live-update connection (realtime/socket.ts).
export async function findUserByToken(token: string | null | undefined): Promise<AuthUser> {
    if (!token) {
        throw new AppError(
            401,
            "Authentication required",
            "UNAUTHENTICATED"
        );
    }

    let userId: number;

    try {
        const payload = jwt.verify(token, env.JWT_SECRET, {
            algorithms: ["HS256"],
        });

        userId = Number(
            typeof payload === "string"
                ? NaN
                : payload.sub ?? payload.id
        );
    } catch {
        throw new AppError(
            401,
            "Invalid or expired token",
            "INVALID_TOKEN"
        );
    }

    if (!Number.isInteger(userId) || userId <= 0) {
        throw new AppError(
            401,
            "Invalid or expired token",
            "INVALID_TOKEN"
        );
    }

    const { rows } = await pool.query<{
        id: number;
        role: UserRole;
        status: "active" | "suspended";
        full_name: string;
        email: string;
    }>(
        `SELECT id, role, status, full_name, email
         FROM users
         WHERE id = $1`,
        [userId]
    );

    const user = rows[0];

    if (!user) {
        throw new AppError(
            401,
            "Invalid or expired token",
            "INVALID_TOKEN"
        );
    }

    if (user.status !== "active") {
        throw new AppError(
            403,
            "This account is suspended",
            "ACCOUNT_SUSPENDED"
        );
    }

    return {
        id: user.id,
        role: user.role,
        fullName: user.full_name,
        email: user.email,
    };
}

export const authenticate: RequestHandler = async (req, _res, next) => {
    req.user = await findUserByToken(readToken(
        req.headers.authorization,
        req.cookies?.accessToken ?? req.cookies?.token
    ));

    next();
};
