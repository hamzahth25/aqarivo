import { Router } from "express";
import { pool } from "../config/database";
import adminRoutes from "./admin-routes";
import locationRoutes from "./locations-routes";
import propertyTypeRoutes from "./propertyTypes-routes";
import subscriptionPlanRoutes from "./subscriptionPlans-routes";
import subscriptionRoutes from "./subscriptions-routes";
import paymentRoutes from "./payments-routes";
import featuredPropertyRoutes from "./featuredProperties-routes";
import analyticsRoutes from "./analytics-routes";
import { adminReportRoutes, reportRoutes } from "./reports.routes";
import authRoutes from "./auth-routes";
import profileRoutes from "./profile-routes";

const router = Router();

router.use("/reports", reportRoutes);
router.use("/admin/reports", adminReportRoutes);
// Reference data (AQR-56) must come before the catch-all admin router.
router.use(locationRoutes);
router.use(propertyTypeRoutes);
router.use(subscriptionPlanRoutes);
router.use(subscriptionRoutes);
router.use(paymentRoutes);
router.use(featuredPropertyRoutes);
router.use(analyticsRoutes);
router.use("/auth", authRoutes);
router.use("/profile", profileRoutes);
router.use("/admin", adminRoutes);

router.get("/health", async (_req, res) => {
    try {
        await pool.query("SELECT 1");

        res.status(200).json({
            success: true,
            data: {
                service: "AQARIVO API",
                database: "connected",
            },
        });
    } catch {
        res.status(503).json({
            success: false,
            message: "Database is unavailable",
        });
    }
});

export default router;