import { Router } from "express";
import { pool } from "../config/database";

const router = Router();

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