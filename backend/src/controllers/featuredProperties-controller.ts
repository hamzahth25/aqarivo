import type { RequestHandler } from "express";

import * as service from "../services/featuredProperties-service";
import { featureBody, listFeaturedQuery, propertyIdParams } from "../validators/featuredProperties-validator";

export const listPublic: RequestHandler = async (req, res) => {
    const { limit } = listFeaturedQuery.parse(req.query);
    // A promotion may end any minute, so keep the copy short.
    res.set("Cache-Control", "public, max-age=60");
    res.json({ success: true, data: await service.listPublic(limit) });
};

export const listMine: RequestHandler = async (req, res) => {
    res.json({ success: true, data: await service.listMine(req.user!.id) });
};

export const feature: RequestHandler = async (req, res) => {
    const { propertyId, days } = featureBody.parse(req.body);
    res.status(201).json({ success: true, data: await service.feature(req.user!.id, propertyId, days) });
};

export const unfeature: RequestHandler = async (req, res) => {
    const { propertyId } = propertyIdParams.parse(req.params);
    await service.unfeature(req.user!.id, propertyId);
    res.status(204).end();
};
