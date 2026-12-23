import { Router } from "express";

import * as c from "../controllers/locations-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";

const router = Router();
const admin = [authenticate, requireRole("admin"), csrfProtection];

// Public reads: used by search filters and the listing form.
router.get("/countries", c.publicList.countries);
router.get("/cities", c.publicList.cities);

// Admin management.
router.get("/admin/countries", ...admin, c.adminList.countries);
router.post("/admin/countries", ...admin, c.createCountry);
router.patch("/admin/countries/:id", ...admin, c.updateCountry);
router.delete("/admin/countries/:id", ...admin, c.deleteCountry);

router.get("/admin/cities", ...admin, c.adminList.cities);
router.post("/admin/cities", ...admin, c.createCity);
router.patch("/admin/cities/:id", ...admin, c.updateCity);
router.delete("/admin/cities/:id", ...admin, c.deleteCity);

export default router;
