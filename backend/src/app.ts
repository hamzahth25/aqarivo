import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import path from "node:path";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

import { env } from "./config/env";
import apiRoutes from "./routes";
import { errorHandler } from "./middlewares/errorHandler";

const app = express();

app.disable("x-powered-by");

// The hosting platform's HTTPS proxy sits in front of us. Trust that one hop, so rate limits see the visitor's address.
if (env.NODE_ENV === "production") app.set("trust proxy", 1);

const website = env.FRONTEND_DIST ? path.resolve(env.FRONTEND_DIST) : null;

/** The security policy allows exactly the inline scripts that are in our own pages, identified by their hash. */
function inlineScriptHashes(dir: string): string[] {
    return ["index.html", "offline.html"].flatMap((file) => {
        const full = path.join(dir, file);
        if (!existsSync(full)) return [];
        const html = readFileSync(full, "utf-8").replace(/\r\n/g, "\n"); // browsers hash with plain newlines
        return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
            (match) => `'sha256-${createHash("sha256").update(match[1]).digest("base64")}'`
        );
    });
}

app.use(
    helmet(
        website
            ? {
                  contentSecurityPolicy: {
                      directives: {
                          scriptSrc: ["'self'", ...inlineScriptHashes(website)],
                          // Listing photos and map tiles are served from other https addresses.
                          imgSrc: ["'self'", "data:", "blob:", "https:"],
                      },
                  },
              }
            : {}
    )
);

app.use(
    cors({
        origin: env.FRONTEND_ORIGIN,
        credentials: true,
    })
);

app.use(cookieParser());

// Only avatars are public. Property photos go through /api/v1/media, which checks who may see them.
app.use(
    "/uploads/avatars",
    express.static(path.resolve(__dirname, "../uploads/avatars"), {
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

if (website) {
    app.use(
        express.static(website, {
            index: false,
            setHeaders: (res, file) => {
                // Built assets have a hash in their name; everything else must be checked for a new version.
                const hashed = file.startsWith(path.join(website, "assets") + path.sep);
                res.setHeader("Cache-Control", hashed ? "public, max-age=31536000, immutable" : "no-cache");
            },
        })
    );
    // The React router handles page addresses such as /admin, so they all get index.html.
    app.use((req, res, next) => {
        const isPage = req.method === "GET" && !/^\/(api|uploads)(\/|$)/.test(req.path) && !path.extname(req.path);
        if (!isPage) return next();
        res.sendFile(path.join(website, "index.html"), { headers: { "Cache-Control": "no-cache" } });
    });
}

app.use((_req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found",
    });
});

app.use(errorHandler);

export default app;