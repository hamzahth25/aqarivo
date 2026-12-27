import { Router } from "express";

import { recordPropertyView } from "../controllers/propertyViews.controller";
import { csrfForSignedIn } from "../middlewares/csrf-protection";
import { viewLimiter } from "../middlewares/rateLimits";
import { identifyVisitor } from "../middlewares/visitor.middleware";

const router = Router();

// Guests are counted too
router.post("/:id/views", csrfForSignedIn, viewLimiter, identifyVisitor, recordPropertyView);

export default router;
