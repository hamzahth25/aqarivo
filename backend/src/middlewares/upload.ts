import multer from "multer";
import type { RequestHandler } from "express";

import { AppError } from "../utils/apiResponse";

const uploader = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 10 * 1024 * 1024,
        files: 1,
        fields: 2,
        parts: 3,
        fieldSize: 100
    },

    fileFilter: (_req, file, callback) => {
        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowed.includes(file.mimetype)) {
            return callback(
                new AppError(400, "Unsupported image format")
            );
        }

        callback(null, true);
    }
});

export const uploadPropertyImage: RequestHandler = (
    req,
    res,
    next
) => {
    if (!req.is("multipart/form-data")) {
        return next(
            new AppError(415, "Multipart form data required")
        );
    }

    uploader.single("image")(req, res, error => {
        if (error instanceof multer.MulterError) {
            const status =
                error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

            return next(
                new AppError(status, "Invalid image upload")
            );
        }

        next(error);
    });
};
