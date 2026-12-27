import { Router } from "express";

import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";
import { ownerChangeLimiter, publicLimiter } from "../middlewares/rateLimits";
import { validate } from "../middlewares/validate";
import {
    availabilitySchema,
    propertySchema
} from "../validators/properties.validator";
import * as controller from "../controllers/properties.controller";
import discoveryRoutes from "./discovery.routes";
import priceHistoryRoutes from "./priceHistory.routes";
import propertyViewsRoutes from "./propertyViews.routes";

const router = Router();
const ownerOnly = [authenticate, requireRole("owner")];
const ownerChange = [...ownerOnly, csrfProtection, ownerChangeLimiter];

router.use(publicLimiter);

// Fixed paths such as /map must be registered before /:id
router.use(discoveryRoutes);
router.use(priceHistoryRoutes);
router.use(propertyViewsRoutes);

router.get("/mine", ownerOnly, controller.getMyProperties);
router.get("/mine/summary", ownerOnly, controller.getMySummary);
router.get("/mine/:id", ownerOnly, controller.getMyProperty);

router.post(
    "/",
    ownerChange,
    validate(propertySchema),
    controller.createProperty
);

router.put(
    "/:id",
    ownerChange,
    validate(propertySchema),
    controller.updateProperty
);

router.patch(
    "/:id/availability",
    ownerChange,
    validate(availabilitySchema),
    controller.updateAvailability
);

router.delete("/:id", ownerChange, controller.archiveProperty);

router.get("/:id", controller.getPublicProperty);

export default router;
