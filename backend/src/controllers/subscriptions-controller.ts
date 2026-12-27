import type { RequestHandler } from "express";

import * as service from "../services/subscriptions-service";

export const getMine: RequestHandler = async (req, res) => {
    res.json({ success: true, data: await service.getMySubscription(req.user!.id) });
};
