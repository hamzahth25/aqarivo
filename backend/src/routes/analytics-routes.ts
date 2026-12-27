import { Router } from "express";

import * as c from "../controllers/analytics-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";

const router = Router();

// Private to the signed-in owner, and only about that owner's own listings.
router.get("/owner/analytics", authenticate, requireRole("owner"), c.ownerAnalytics);

// Whole-platform statistics, admins only.
router.get("/admin/analytics", authenticate, requireRole("admin"), c.platformStats);

export default router;
