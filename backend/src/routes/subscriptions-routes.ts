import { Router } from "express";

import * as c from "../controllers/subscriptions-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";

const router = Router();

// The signed-in owner's plan, limits and usage.
router.get("/subscriptions/me", authenticate, requireRole("owner"), c.getMine);

export default router;
