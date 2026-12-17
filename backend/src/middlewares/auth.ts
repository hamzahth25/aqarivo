/**
 * Minimal authentication contract used by the admin module.
 *
 * Developer 2 owns the real auth system (register / login / refresh). This file
 * only reads what that system issues, so it can be replaced or merged without
 * touching the admin code. Assumptions to confirm with Developer 2:
 *   - the JWT is signed with JWT_SECRET (HS256) and carries the user id in `sub`
 *   - it is sent as `Authorization: Bearer <token>` or in the `token` cookie
 *
 * The role check lives in authorize.ts; the Request.user typing in types/express.d.ts.
 *
 * The user is re-read from the database on every request, so a suspension takes
 * effect immediately and an old token cannot keep an admin or owner active.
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

function readToken(
    authorization: string | undefined,
    cookieToken: unknown
): string | null {
    if (authorization?.startsWith("Bearer ")) {
        return authorization.slice(7).trim() || null;
    }

    return typeof cookieToken === "string" && cookieToken ? cookieToken : null;
}

export const authenticate: RequestHandler = async (req, _res, next) => {
    const token = readToken(req.headers.authorization, req.cookies?.token);

    if (!token) {
        throw new AppError(401, "Authentication required", "UNAUTHENTICATED");
    }

    let userId: number;

    try {
        const payload = jwt.verify(token, env.JWT_SECRET, {
            algorithms: ["HS256"],
        });
        userId = Number(typeof payload === "string" ? NaN : payload.sub);
    } catch {
        throw new AppError(401, "Invalid or expired token", "INVALID_TOKEN");
    }

    if (!Number.isInteger(userId) || userId <= 0) {
        throw new AppError(401, "Invalid or expired token", "INVALID_TOKEN");
    }

    const { rows } = await pool.query<{
        id: number;
        role: UserRole;
        status: "active" | "suspended";
        full_name: string;
        email: string;
    }>("SELECT id, role, status, full_name, email FROM users WHERE id = $1", [
        userId,
    ]);

    const user = rows[0];

    if (!user) {
        throw new AppError(401, "Invalid or expired token", "INVALID_TOKEN");
    }

    if (user.status !== "active") {
        throw new AppError(403, "This account is suspended", "ACCOUNT_SUSPENDED");
    }

    req.user = {
        id: user.id,
        role: user.role,
        fullName: user.full_name,
        email: user.email,
    };

    next();
};
