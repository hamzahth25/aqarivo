import { Router } from "express";

import * as controller from "../controllers/discovery.controller";
import { aiLimiter } from "../middlewares/rateLimits";

const router = Router();

router.get("/", controller.searchProperties);
router.get("/map", controller.searchMap);
router.get("/map/markers", controller.getMapMarkers);
router.get("/featured", controller.getFeaturedProperties);
router.get("/smart-search", aiLimiter, controller.smartSearch);

export default router;
