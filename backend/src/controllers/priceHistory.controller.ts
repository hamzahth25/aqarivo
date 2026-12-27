import type { Request, Response } from "express";

import { getPriceHistory } from "../services/priceHistory.service";
import { getIdParam, getUserId } from "../utils/requestParams";

export const getPublicPriceHistory = async (req: Request, res: Response) => {
    const history = await getPriceHistory(getIdParam(req));

    res.json({ success: true, data: history });
};

export const getMyPriceHistory = async (req: Request, res: Response) => {
    const history = await getPriceHistory(getIdParam(req), getUserId(req));

    res.set("Cache-Control", "private, no-store");
    res.json({ success: true, data: history });
};
