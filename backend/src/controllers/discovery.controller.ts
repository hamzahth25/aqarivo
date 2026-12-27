import type { Request, Response } from "express";
import type { ZodError } from "zod";

import * as service from "../services/discovery.service";
import { smartSearch as runSmartSearch } from "../services/smartSearch.service";
import {
    discoverySchema,
    mapSchema,
    smartSearchSchema
} from "../validators/discovery.validator";

// Public search, map, featured listings and Smart Search.
// Filters are checked here; the SQL is in discovery.repository.

function sendInvalidFilters(res: Response, error: ZodError) {
    res.status(400).json({
        success: false,
        message: "Invalid discovery filters",
        errors: error.issues.map(issue => ({
            field: issue.path.join("."),
            message: issue.message
        }))
    });
}

export const searchProperties = async (req: Request, res: Response) => {
    const parsed = discoverySchema.safeParse(req.query);
    if (!parsed.success) return sendInvalidFilters(res, parsed.error);

    const { items, pagination } = await service.searchProperties(parsed.data);
    res.json({ success: true, data: items, meta: pagination });
};

export const searchMap = async (req: Request, res: Response) => {
    const parsed = mapSchema.safeParse(req.query);
    if (!parsed.success) return sendInvalidFilters(res, parsed.error);

    const { items, pagination } = await service.searchMap(parsed.data);
    res.json({ success: true, data: items, meta: pagination });
};

export const getMapMarkers = async (req: Request, res: Response) => {
    const parsed = mapSchema.safeParse(req.query);
    if (!parsed.success) return sendInvalidFilters(res, parsed.error);

    const { items, pagination } = await service.getMapMarkers(parsed.data);
    res.json({ success: true, data: items, meta: pagination });
};

export const getFeaturedProperties = async (_req: Request, res: Response) => {
    const properties = await service.getFeaturedProperties();
    res.json({ success: true, data: properties });
};

export const smartSearch = async (req: Request, res: Response) => {
    const parsed = smartSearchSchema.safeParse(req.query);
    if (!parsed.success) return sendInvalidFilters(res, parsed.error);

    const { items, pagination, search } = await runSmartSearch(
        parsed.data,
        // Validation above already proved that every value is text
        req.query as Record<string, string>,
        res.locals.aiLimitReached === true
    );
    res.json({ success: true, data: items, meta: { ...pagination, search } });
};
