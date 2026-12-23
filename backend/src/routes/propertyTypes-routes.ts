import { Router } from "express";

import { lookupHandlers } from "../controllers/propertyTypes-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";

const router = Router();
const admin = [authenticate, requireRole("admin"), csrfProtection];

// Property types and amenities have the same API under two names.
for (const [kind, path] of [["propertyTypes", "property-types"], ["amenities", "amenities"]] as const) {
    const h = lookupHandlers(kind);
    router.get(`/${path}`, h.publicList);
    router.get(`/admin/${path}`, ...admin, h.adminList);
    router.post(`/admin/${path}`, ...admin, h.create);
    router.patch(`/admin/${path}/:id`, ...admin, h.update);
    router.delete(`/admin/${path}/:id`, ...admin, h.remove);
}

export default router;
