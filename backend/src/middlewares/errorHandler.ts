import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

import { AppError } from "../utils/apiResponse";

export const errorHandler: ErrorRequestHandler = (
    error,
    _req,
    res,
    next
) => {
    if (res.headersSent) {
        next(error);
        return;
    }

    if (error?.type === "entity.parse.failed") {
        res.status(400).json({
            success: false,
            message: "Invalid JSON request",
        });
        return;
    }

    if (error?.type === "entity.too.large") {
        res.status(413).json({
            success: false,
            message: "Request is too large",
        });
        return;
    }

    // Broken encoding in the address, such as /properties/%E0
    if (error instanceof URIError) {
        res.status(400).json({
            success: false,
            message: "Invalid URL",
        });
        return;
    }

    if (error?.name === "MulterError") {
        res.status(400).json({
            success: false,
            message: error.code === "LIMIT_FILE_SIZE"
                ? "Avatar must be 2 MB or smaller"
                : "Invalid avatar upload",
            code: "INVALID_AVATAR",
        });
        return;
    }

    if (error instanceof ZodError) {
        res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: error.issues.map((issue) => ({
                field: issue.path.join("."),
                message: issue.message,
            })),
        });
        return;
    }

    if (error instanceof AppError) {
        res.status(error.status).json({
            success: false,
            message: error.message,
            ...(error.code ? { code: error.code } : {}),
        });
        return;
    }

    console.error(error);

    res.status(500).json({
        success: false,
        message: "Internal server error",
    });
};
