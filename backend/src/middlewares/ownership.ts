import type { RequestHandler } from "express";

import { pool } from "../config/database";
import { AppError } from "../utils/apiResponse";

// Check whether the authenticated user owns a property.
export const requirePropertyOwnership: RequestHandler = async (
    req,
    _res,
    next
) => {
    // Authentication must run before this middleware.
    if (!req.user) {
        throw new AppError(
            401,
            "Authentication required",
            "UNAUTHENTICATED"
        );
    }

    // Admins can access properties without ownership checks.
    if (req.user.role === "admin") {
        return next();
    }

    const propertyId = Number(req.params.id);

    if (!Number.isInteger(propertyId) || propertyId <= 0) {
        throw new AppError(
            400,
            "Invalid property ID",
            "INVALID_PROPERTY_ID"
        );
    }

   const result = await pool.query<{ owner_id: number }>(
    "SELECT owner_id FROM properties WHERE id = $1",
    [propertyId]
);

    const property = result.rows[0];

    if (!property) {
        throw new AppError(
            404,
            "Property not found",
            "RESOURCE_NOT_FOUND"
        );
    }

    if (property.owner_id !== req.user.id) {
        throw new AppError(
            403,
            "You do not own this property",
            "FORBIDDEN"
        );
    }

    next();
};