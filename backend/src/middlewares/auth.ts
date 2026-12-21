
import type { Request, Response, NextFunction } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";

import { env } from "../config/env";

// Define the allowed user roles
type UserRole = "customer" | "owner" | "admin";

// Verify the JWT access token
export const authenticate = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    // Read the access token from the HttpOnly cookie
    const accessToken = req.cookies?.accessToken;
    console.log(req.cookies);
    if (env.NODE_ENV === "development") {
        console.debug(
            "[auth] accessToken cookie present:",
            typeof accessToken === "string"
        );
    }

    // Reject requests without an access token
    if (typeof accessToken !== "string") {
        return res.status(401).json({
            success: false,
            message: "Authentication required",
            code: "UNAUTHORIZED",
        });
    }

    try {
        // Verify the token signature and expiration
        const decoded = jwt.verify(
            accessToken,
            env.JWT_SECRET
        );

        // Ensure the decoded payload is an object
        if (typeof decoded === "string") {
            return res.status(401).json({
                success: false,
                message: "Invalid access token",
                code: "INVALID_TOKEN",
            });
        }

        const payload = decoded as JwtPayload & {
            id?: unknown;
            role?: unknown;
        };

        // Validate the user ID and role
        const allowedRoles: UserRole[] = [
            "customer",
            "owner",
            "admin",
        ];

        if (
            typeof payload.id !== "number" ||
            !Number.isInteger(payload.id) ||
            typeof payload.role !== "string" ||
            !allowedRoles.includes(payload.role as UserRole)
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid access token",
                code: "INVALID_TOKEN",
            });
        }

        // Attach the authenticated user to the request
        req.user = {
            id: payload.id,
            role: payload.role as UserRole,
        };

        // Continue to the next middleware or controller
        next();

    } catch {
        // Reject expired or invalid JWT tokens
        return res.status(401).json({
            success: false,
            message: "Invalid or expired access token",
            code: "INVALID_TOKEN",
        });
    }
};
