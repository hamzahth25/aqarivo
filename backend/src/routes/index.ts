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
import favoriteRoutes from "./favorites-routes";
import savedSearchRoutes from "./savedSearches-routes";
import appointmentRoutes from "./appointments-routes";
import conversationRoutes from "./conversations-routes";
import notificationRoutes from "./notifications-routes";
import propertiesRouter from "./properties.routes";
import propertyImagesRouter from "./propertyImages.routes";
import mediaRouter from "./media.routes";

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

// Users and communication (Developer 2)
router.use("/favorites", favoriteRoutes);
router.use("/saved-searches", savedSearchRoutes);
router.use("/appointments", appointmentRoutes);
router.use("/conversations", conversationRoutes);
router.use("/notifications", notificationRoutes);

// Marketplace (Developer 1). Each change route adds authenticate and csrfProtection itself.
router.use("/properties", propertyImagesRouter);
router.use("/properties", propertiesRouter);
router.use("/media", mediaRouter);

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