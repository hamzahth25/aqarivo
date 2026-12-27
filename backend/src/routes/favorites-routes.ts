import { Router } from "express";

import * as controller from "../controllers/favorites-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";
import { memberChangeLimiter } from "../middlewares/rateLimits";

/** Mounted at /favorites. Customers only. */
const router = Router();
router.use(authenticate, requireRole("customer"), csrfProtection);

router.get("/", controller.listFavorites);
router.get("/ids", controller.listFavoriteIds);
router.put("/:id", memberChangeLimiter, controller.addFavorite);
router.delete("/:id", memberChangeLimiter, controller.removeFavorite);

export default router;
