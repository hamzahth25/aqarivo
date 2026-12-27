import { Router } from "express";

import * as c from "../controllers/payments-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";

const router = Router();

// No sign-in and no CSRF token here: the Stripe signature is the proof. app.ts gives this path the raw body.
router.post("/payments/webhook", c.webhook);

// The signed-in owner's own history.
router.get("/payments", authenticate, requireRole("owner"), c.listMine);

// Every payment, for admins.
router.get("/admin/payments", authenticate, requireRole("admin"), c.listAll);

export default router;
