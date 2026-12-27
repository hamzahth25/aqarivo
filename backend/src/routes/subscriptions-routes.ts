import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import * as c from "../controllers/subscriptions-controller";
import * as payments from "../controllers/payments-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";

const router = Router();

// Each attempt saves a pending subscription and calls Stripe, so it is limited per account.
const checkoutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: (req) => `user:${req.user!.id}`,
    message: { success: false, message: "Too many checkout attempts. Try again later.", code: "RATE_LIMITED" },
});

// The signed-in owner's plan, limits and usage.
router.get("/subscriptions/me", authenticate, requireRole("owner"), c.getMine);

// Starts a Stripe test payment for a plan; returns the Stripe page to send the browser to.
router.post("/subscriptions/checkout", authenticate, requireRole("owner"), checkoutLimiter, csrfProtection, payments.checkout);

export default router;
