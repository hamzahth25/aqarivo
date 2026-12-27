import { Router } from "express";

import * as controller from "../controllers/appointments-controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";
import { memberChangeLimiter } from "../middlewares/rateLimits";
import { validate } from "../middlewares/validate";
import { appointmentSchema, appointmentStatusSchema } from "../validators/appointments-validator";

/** Mounted at /appointments. Customers request viewings; owners answer them. */
const router = Router();
router.use(authenticate, requireRole("customer", "owner"), csrfProtection);

router.get("/", controller.listAppointments);
router.post("/", requireRole("customer"), memberChangeLimiter, validate(appointmentSchema), controller.requestAppointment);
router.patch("/:id", memberChangeLimiter, validate(appointmentStatusSchema), controller.changeStatus);

export default router;
