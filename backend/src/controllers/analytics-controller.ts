import type { RequestHandler } from "express";

import * as service from "../services/analytics-service";
import { ownerAnalyticsQuery, platformStatsQuery } from "../validators/analytics-validator";

export const ownerAnalytics: RequestHandler = async (req, res) => {
    const { days, property_id } = ownerAnalyticsQuery.parse(req.query);
    // Private to the owner: never store it in a shared cache or the browser history cache.
    res.set("Cache-Control", "private, no-store");
    res.json({ success: true, data: await service.getOwnerAnalytics(req.user!.id, days, property_id) });
};

export const platformStats: RequestHandler = async (req, res) => {
    const { from, to } = platformStatsQuery.parse(req.query);
    res.set("Cache-Control", "private, no-store");
    res.json({ success: true, data: await service.getPlatformStats(from, to) });
};
