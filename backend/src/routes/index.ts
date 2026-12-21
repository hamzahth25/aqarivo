import { Router } from "express";
import { pool } from "../config/database";
import adminRoutes from "./admin-routes";
import { adminReportRoutes, reportRoutes } from "./reports.routes";

const router = Router();

router.use("/reports", reportRoutes);
router.use("/admin/reports", adminReportRoutes);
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