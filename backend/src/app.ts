import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { env } from "./config/env";
import apiRoutes from "./routes/index";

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


// Register raw-body webhooks before the JSON parser.

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use("/api/v1", apiRoutes);

app.use((_req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found",
    });
});

app.use(errorHandler);

export default app;