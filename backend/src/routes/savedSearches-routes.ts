import { Router } from "express";

import * as controller from "../controllers/savedSearches-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";
import { memberChangeLimiter } from "../middlewares/rateLimits";
import { validate } from "../middlewares/validate";
import { savedSearchSchema, searchAlertsSchema } from "../validators/savedSearches-validator";

/** Mounted at /saved-searches. Customers only. */
const router = Router();
router.use(authenticate, requireRole("customer"), csrfProtection);

router.get("/", controller.listSearches);
router.post("/", memberChangeLimiter, validate(savedSearchSchema), controller.createSearch);
router.patch("/:id", memberChangeLimiter, validate(searchAlertsSchema), controller.setAlerts);
router.delete("/:id", memberChangeLimiter, controller.deleteSearch);

export default router;
