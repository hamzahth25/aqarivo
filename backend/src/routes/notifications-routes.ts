import { Router } from "express";

import * as controller from "../controllers/notifications-controller";
import { authenticate } from "../middlewares/auth";
import { csrfProtection } from "../middlewares/csrf-protection";

/** Mounted at /notifications. Every signed-in user sees their own. */
const router = Router();
router.use(authenticate, csrfProtection);

router.get("/", controller.listNotifications);
router.get("/unread", controller.getUnread);
router.patch("/", controller.markAllRead);
router.patch("/:id", controller.markRead);

export default router;
