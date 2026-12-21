import { Router } from "express";
import { pool } from "../config/database";
import authRoutes from "./auth-routes";

const router = Router();



router.use("/auth", authRoutes);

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
    } catch (error) {
        console.error("Database health check failed:", error);
        res.status(503).json({
            success: false,
            message: "Database is unavailable",
        });
    }
});

export default router;