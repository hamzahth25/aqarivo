import type { RequestHandler } from "express";

import * as service from "../services/favorites-service";
import { getIdParam } from "../utils/requestParams";

export const listFavorites: RequestHandler = async (req, res) => {
    res.json({ success: true, data: await service.listFavorites(req.user!.id) });
};

export const listFavoriteIds: RequestHandler = async (req, res) => {
    res.json({ success: true, data: await service.listFavoriteIds(req.user!.id) });
};

export const addFavorite: RequestHandler = async (req, res) => {
    const id = getIdParam(req);
    await service.addFavorite(req.user!.id, id);
    res.json({ success: true, data: { id } });
};

export const removeFavorite: RequestHandler = async (req, res) => {
    const id = getIdParam(req);
    await service.removeFavorite(req.user!.id, id);
    res.json({ success: true, data: { id } });
};
