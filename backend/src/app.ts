import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import path from "node:path";

import { env } from "./config/env";
import apiRoutes from "./routes";
import { errorHandler } from "./middlewares/errorHandler";

const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(
    cors({
        origin: env.FRONTEND_ORIGIN,
        credentials: true,
    })
);

app.use(cookieParser());

app.use(
    "/uploads",
    express.static(path.resolve(__dirname, "../uploads"), {
        dotfiles: "deny",
        index: false,
        setHeaders: (res) => {
            res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        },
    })
);

// Register raw-body webhooks before the JSON parser. Stripe's signature covers the exact bytes.
app.use("/api/v1/payments/webhook", express.raw({ type: "application/json", limit: "1mb" }));

app.use(express.json({ limit: "1mb" }));

app.use("/api/v1", apiRoutes);

app.use((_req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found",
    });
});

app.use(errorHandler);

export default app;