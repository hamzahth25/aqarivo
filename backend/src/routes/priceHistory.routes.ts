import { Router } from "express";

import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import {
    getMyPriceHistory,
    getPublicPriceHistory
} from "../controllers/priceHistory.controller";

const router = Router();

router.get(
    "/mine/:id/price-history",
    authenticate,
    requireRole("owner"),
    getMyPriceHistory
);

router.get("/:id/price-history", getPublicPriceHistory);

export default router;
