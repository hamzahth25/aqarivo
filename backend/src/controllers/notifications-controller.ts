import type { RequestHandler } from "express";

import * as service from "../services/notifications-service";
import { getIdParam } from "../utils/requestParams";
import { paginationSchema } from "../validators/common.validator";

export const listNotifications: RequestHandler = async (req, res) => {
    const { page, limit } = paginationSchema.parse(req.query);
    const { rows, total } = await service.listNotifications(req.user!.id, page, limit);
    res.json({ success: true, data: rows, meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) } });
};

export const getUnread: RequestHandler = async (req, res) => {
    res.json({ success: true, data: await service.getUnread(req.user!.id) });
};

export const markRead: RequestHandler = async (req, res) => {
    const id = getIdParam(req);
    await service.markRead(req.user!.id, id);
    res.json({ success: true, data: { id } });
};

export const markAllRead: RequestHandler = async (req, res) => {
    await service.markAllRead(req.user!.id);
    res.json({ success: true, data: null });
};
