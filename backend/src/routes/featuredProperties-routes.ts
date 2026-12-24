import { Router } from "express";

import * as c from "../controllers/featuredProperties-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";

const router = Router();
const owner = [authenticate, requireRole("owner")];

// Public: what the marketplace shows as promoted right now.
router.get("/featured-properties", c.listPublic);

// Owner controls.
router.get("/featured-properties/mine", ...owner, c.listMine);
router.post("/featured-properties", ...owner, csrfProtection, c.feature);
router.delete("/featured-properties/:propertyId", ...owner, csrfProtection, c.unfeature);

export default router;
