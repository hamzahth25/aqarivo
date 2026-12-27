import type { RequestHandler } from "express";

import * as service from "../services/savedSearches-service";
import { getIdParam } from "../utils/requestParams";

export const listSearches: RequestHandler = async (req, res) => {
    res.json({ success: true, data: await service.listSearches(req.user!.id) });
};

export const createSearch: RequestHandler = async (req, res) => {
    const data = await service.createSearch(req.user!.id, req.body.name, req.body.filters);
    res.status(201).json({ success: true, data });
};

export const setAlerts: RequestHandler = async (req, res) => {
    const id = getIdParam(req);
    await service.setAlerts(req.user!.id, id, req.body.alerts_enabled);
    res.json({ success: true, data: { id, alerts_enabled: req.body.alerts_enabled } });
};

export const deleteSearch: RequestHandler = async (req, res) => {
    const id = getIdParam(req);
    await service.deleteSearch(req.user!.id, id);
    res.json({ success: true, data: { id } });
};
