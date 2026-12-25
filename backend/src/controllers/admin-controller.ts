import type { RequestHandler } from "express";

import * as service from "../services/admin-service";
import {
    idParams,
    listPropertiesQuery,
    listUsersQuery,
    moderationBody,
    updateUserStatusBody,
} from "../validators/admin-validator";

export const listUsers: RequestHandler = async (req, res) => {
    const query = listUsersQuery.parse(req.query);
    const { rows, total } = await service.listUsers(query);

    res.json({
        success: true,
        data: rows,
        meta: { page: query.page, limit: query.limit, total, total_pages: Math.max(1, Math.ceil(total / query.limit)) },
    });
};

export const updateUserStatus: RequestHandler = async (req, res) => {
    const { id } = idParams.parse(req.params);
    const { status } = updateUserStatusBody.parse(req.body);

    const user = await service.updateUserStatus(req.user!.id, id, status);

    res.json({ success: true, data: user });
};

export const listProperties: RequestHandler = async (req, res) => {
    const query = listPropertiesQuery.parse(req.query);
    const { rows, total } = await service.listProperties(query);

    res.json({
        success: true,
        data: rows,
        meta: { page: query.page, limit: query.limit, total, total_pages: Math.max(1, Math.ceil(total / query.limit)) },
    });
};

export const getProperty: RequestHandler = async (req, res) => {
    const { id } = idParams.parse(req.params);

    res.json({ success: true, data: await service.getProperty(id) });
};

export const moderateProperty: RequestHandler = async (req, res) => {
    const { id } = idParams.parse(req.params);
    const { action, note } = moderationBody.parse(req.body);

    const property = await service.moderateProperty(req.user!.id, id, action, note ?? null);

    res.json({ success: true, data: property });
};
