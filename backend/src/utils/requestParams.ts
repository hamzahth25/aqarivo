import type { Request } from "express";

import { idParamSchema } from "../validators/common.validator";
import { AppError } from "./apiResponse";

export const getUserId = (req: Request): number => {
    if (!req.user) {
        throw new AppError(401, "Login required");
    }

    return req.user.id;
};

export const getIdParam = (req: Request, name = "id"): number => {
    const parsed = idParamSchema.safeParse(req.params[name]);

    if (!parsed.success) {
        throw new AppError(400, "Invalid ID");
    }

    return parsed.data;
};
