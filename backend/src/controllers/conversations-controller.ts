import type { RequestHandler } from "express";

import * as service from "../services/conversations-service";
import { getIdParam } from "../utils/requestParams";
import { messagesQuery } from "../validators/conversations-validator";

export const startConversation: RequestHandler = async (req, res) => {
    res.status(201).json({ success: true, data: await service.startConversation(req.user!.id, req.body.property_id) });
};

export const listConversations: RequestHandler = async (req, res) => {
    res.json({ success: true, data: await service.listConversations(req.user!.id) });
};

export const listMessages: RequestHandler = async (req, res) => {
    const { before, limit } = messagesQuery.parse(req.query);
    res.json({ success: true, data: await service.listMessages(req.user!.id, getIdParam(req), limit, before) });
};

export const sendMessage: RequestHandler = async (req, res) => {
    const data = await service.sendMessage(req.user!.id, getIdParam(req), req.body.body);
    res.status(201).json({ success: true, data });
};

export const markRead: RequestHandler = async (req, res) => {
    const id = getIdParam(req);
    await service.markConversationRead(req.user!.id, id);
    res.json({ success: true, data: { id } });
};
