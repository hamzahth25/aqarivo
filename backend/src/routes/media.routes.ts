import { Router } from "express";

import { authenticate } from "../middlewares/auth";
import { photoLimiter } from "../middlewares/rateLimits";
import { AppError } from "../utils/apiResponse";

import {
    findMediaAccess
} from "../repositories/propertyImages.repository";

import type {
    MediaAccess
} from "../repositories/propertyImages.repository";

import { getStoragePath, imageExists } from "../services/storage.service";

const router = Router();

router.use(photoLimiter);

router.get(
    "/:key",

    // Find image ownership and visibility
    async (req, res, next) => {
        const key = req.params.key;

        if (!/^[a-f0-9-]{36}\.webp$/.test(key)) {
            throw new AppError(404, "Image not found", "NOT_FOUND");
        }

        const image = await findMediaAccess(key);

        if (!image) {
            throw new AppError(404, "Image not found", "NOT_FOUND");
        }

        res.locals.media = image;

        next();
    },

    // Private images require authentication
    (req, res, next) => {
        const image = res.locals.media as MediaAccess;

        if (image.is_public) {
            return next();
        }

        return authenticate(req, res, next);
    },

    // Verify image access permissions before sending the file
    async (req, res, next) => {
        const image = res.locals.media as MediaAccess;

        if (
            !image.is_public &&
            req.user?.id !== image.owner_id &&
            req.user?.role !== "admin"
        ) {
            throw new AppError(404, "Image not found", "NOT_FOUND");
        }

        res.setHeader(
            "Cross-Origin-Resource-Policy",
            "same-site"
        );

        // Private photos are never stored by the browser.
        // Public photos are stored, but "no-cache" makes the browser ask first.
        // This repeats the access check and answers 304 without the file.
        res.setHeader(
            "Cache-Control",
            image.is_public ? "private, no-cache" : "private, no-store"
        );

        // Photos uploaded before small copies existed use the full file
        const useSmall =
            req.query.size === "small" &&
            await imageExists(image.public_id, "small");

        res.sendFile(
            getStoragePath(image.public_id, useSmall ? "small" : "full"),
            error => {
                if (!error) return;

                const status = (
                    error as Error & { status?: number }
                ).status;

                if (status === 404) {
                    next(new AppError(404, "Image not found", "NOT_FOUND"));
                } else {
                    next(error);
                }
            }
        );
    }
);

export default router;
