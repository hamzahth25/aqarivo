import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import * as controller from "../controllers/reports.controller";
import { authenticate } from "../middlewares/auth";
import { requireRole } from "../middlewares/authorize";
import { csrfProtection } from "../middlewares/csrf-protection";

// Any signed-in user can report. Limited per account to stop report spam.
const reportLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    keyGenerator: (req) => `user:${req.user!.id}`,
    message: { success: false, message: "Too many reports. Try again later.", code: "RATE_LIMITED" },
});

/** Mounted at /reports */
export const reportRoutes = Router();
reportRoutes.post("/", authenticate, reportLimiter, csrfProtection, controller.createReport);

/** Mounted at /admin/reports */
export const adminReportRoutes = Router();
adminReportRoutes.use(authenticate, requireRole("admin"), csrfProtection);
adminReportRoutes.get("/", controller.listReports);
adminReportRoutes.patch("/:id", controller.updateReport);
