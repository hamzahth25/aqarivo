import type { RequestHandler } from "express";

import { AppError } from "../utils/apiResponse";
import type { UserRole } from "./auth";

/** Allow the request only if the authenticated user has one of the given roles. Use after `authenticate`. */
export function requireRole(...roles: UserRole[]): RequestHandler {
    return (req, _res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            throw new AppError(403, "You do not have access to this resource", "FORBIDDEN");
        }

        next();
    };
}
