import type { Request, Response } from "express";

import * as service from "../services/properties.service";
import { AppError } from "../utils/apiResponse";
import { getIdParam, getUserId } from "../utils/requestParams";
import { paginationSchema } from "../validators/common.validator";

// Listings: read the request, call the service, send the team's reply format.
// The rules (ownership, limits, review status) live in properties.service.

export const createProperty = async (req: Request, res: Response) => {
    const property = await service.createProperty(getUserId(req), req.body);

    res.status(201).json({ success: true, data: property });
};

export const getMyProperties = async (req: Request, res: Response) => {
    const parsed = paginationSchema.safeParse(req.query);

    if (!parsed.success) {
        throw new AppError(400, "Invalid pagination parameters");
    }

    const { page, limit } = parsed.data;
    const { items, pagination } = await service.getOwnerProperties(
        getUserId(req), page, limit
    );

    res.json({ success: true, data: items, meta: pagination });
};

export const getMySummary = async (req: Request, res: Response) => {
    const summary = await service.getOwnerSummary(getUserId(req));

    res.json({ success: true, data: summary });
};

export const getMyProperty = async (req: Request, res: Response) => {
    const property = await service.getPropertyDetails(
        getIdParam(req), getUserId(req)
    );

    res.json({ success: true, data: property });
};

export const getPublicProperty = async (req: Request, res: Response) => {
    const property = await service.getPropertyDetails(getIdParam(req));

    res.json({ success: true, data: property });
};

export const updateProperty = async (req: Request, res: Response) => {
    const property = await service.updateProperty(
        getIdParam(req), getUserId(req), req.body
    );

    res.json({ success: true, data: property });
};

export const updateAvailability = async (req: Request, res: Response) => {
    const property = await service.changeAvailability(
        getIdParam(req), getUserId(req), req.body.availability
    );

    res.json({ success: true, data: property });
};

export const archiveProperty = async (req: Request, res: Response) => {
    const property = await service.archiveProperty(
        getIdParam(req), getUserId(req)
    );

    res.json({ success: true, data: property });
};
