import type { Request, Response } from "express";
import { z } from "zod";

import { AppError } from "../utils/apiResponse";
import { getIdParam, getUserId } from "../utils/requestParams";
import { idSchema } from "../validators/common.validator";
import * as service from "../services/propertyImages.service";

// Photos of a listing and "submit for review". Only the owner reaches these
// handlers; the service checks again that the listing is theirs.

export const uploadImage = async (
    req: Request,
    res: Response
) => {
    if (!req.file) {
        throw new AppError(400, "Image is required");
    }

    const parsed = z.enum(["standard", "panorama"])
        .default("standard")
        .safeParse(req.body.image_type);

    if (!parsed.success) {
        throw new AppError(400, "Invalid image type");
    }

    const image = await service.addImage(
        getUserId(req),
        getIdParam(req),
        req.file.buffer,
        parsed.data
    );

    res.status(201).json({
        success: true,
        data: image
    });
};

export const changeCover = async (
    req: Request,
    res: Response
) => {
    const image = await service.changeCover(
        getUserId(req),
        getIdParam(req),
        getIdParam(req, "imageId")
    );

    res.status(200).json({
        success: true,
        data: image
    });
};

export const reorderImages = async (
    req: Request,
    res: Response
) => {
    const parsed = z.object({
        image_ids: z.array(idSchema).min(1).max(20)
    }).strict().safeParse(req.body);

    if (!parsed.success) {
        throw new AppError(400, "Invalid image order");
    }

    const result = await service.reorderImages(
        getUserId(req),
        getIdParam(req),
        parsed.data.image_ids
    );

    res.status(200).json({
        success: true,
        data: result
    });
};

export const deleteImage = async (
    req: Request,
    res: Response
) => {
    const imageId = getIdParam(req, "imageId");

    await service.removePropertyImage(
        getUserId(req),
        getIdParam(req),
        imageId
    );

    res.status(200).json({
        success: true,
        data: { id: imageId }
    });
};

export const submitProperty = async (
    req: Request,
    res: Response
) => {
    const property = await service.submitForReview(
        getUserId(req),
        getIdParam(req)
    );

    res.status(200).json({
        success: true,
        data: property
    });
};
