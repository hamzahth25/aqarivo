import type { ErrorRequestHandler } from "express";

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

    console.error(error);

    res.status(500).json({
        success: false,
        message: "Internal server error",
    });
};