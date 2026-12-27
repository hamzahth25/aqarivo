import { Router } from "express";

import * as controller from "../controllers/conversations-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";
import { memberChangeLimiter } from "../middlewares/rateLimits";
import { validate } from "../middlewares/validate";
import { messageSchema, startConversationSchema } from "../validators/conversations-validator";

/** Mounted at /conversations. The customer starts one; then both sides can write. */
const router = Router();
router.use(authenticate, requireRole("customer", "owner"), csrfProtection);

router.get("/", controller.listConversations);
router.post("/", requireRole("customer"), memberChangeLimiter, validate(startConversationSchema), controller.startConversation);
router.get("/:id/messages", controller.listMessages);
router.post("/:id/messages", memberChangeLimiter, validate(messageSchema), controller.sendMessage);
router.patch("/:id/read", controller.markRead);

export default router;
