import { Router } from "express";

import * as c from "../controllers/subscriptionPlans-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";

const router = Router();
const admin = [authenticate, requireRole("admin"), csrfProtection];

// Public: the pricing page.
router.get("/subscription-plans", c.listPlans);

// Admin management. Plans are deactivated, never deleted, because subscriptions refer to them.
router.get("/admin/subscription-plans", ...admin, c.listAllPlans);
router.post("/admin/subscription-plans", ...admin, c.createPlan);
router.patch("/admin/subscription-plans/:id", ...admin, c.updatePlan);

export default router;
