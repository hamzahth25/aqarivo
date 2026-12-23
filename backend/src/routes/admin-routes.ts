import { Router } from "express";

import * as controller from "../controllers/admin-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";

const router = Router();

// Every admin route: signed in, active account, admin role. Checked before any handler.
router.use(authenticate, requireRole("admin"), csrfProtection);

// Users
router.get("/users", controller.listUsers);
router.patch("/users/:id/status", controller.updateUserStatus);

// Properties (moderation)
router.get("/properties", controller.listProperties);
router.get("/properties/:id", controller.getProperty);
router.patch("/properties/:id/moderation", controller.moderateProperty);

export default router;
