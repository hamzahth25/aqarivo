import type { RequestHandler } from "express";

import { AppError } from "../utils/apiResponse";
import { authenticate } from "./auth";

// Sets req.user when the visitor is signed in. Guests may continue too.
export const identifyVisitor: RequestHandler = async (req, res, next) => {
    try {
        await authenticate(req, res, () => {});
    } catch (error) {
        // "Not signed in" is fine here. A database error is not.
        if (!(error instanceof AppError)) throw error;
    }

    next();
};
