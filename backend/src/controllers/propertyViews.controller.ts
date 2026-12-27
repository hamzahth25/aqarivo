import type { Request, Response } from "express";

import { insertPropertyView } from "../repositories/propertyViews.repository";
import { getIdParam } from "../utils/requestParams";

export const recordPropertyView = async (req: Request, res: Response) => {
    const recorded = await insertPropertyView(getIdParam(req), req.user?.id);

    res.json({ success: true, data: { recorded } });
};
