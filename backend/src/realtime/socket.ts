/**
 * Live updates (Socket.IO). The server only says "something changed"; the page then loads the data through
 * the normal API. So messages are always read and written with the API's own access checks.
 */
import type { Server as HttpServer } from "node:http";

import cookieParser from "cookie-parser";
import type { Request } from "express";
import { Server } from "socket.io";

import { env } from "../config/env";
import { findUserByToken } from "../middlewares/auth";

let io: Server | null = null;

const room = (userId: number) => `user:${userId}`;

export function attachRealtime(server: HttpServer) {
    io = new Server(server, {
        serveClient: false,
        // Browsers always name the website in a WebSocket request, but not in same-site polling requests
        transports: ["websocket"],
        // Cookies are sent from any website, so only our own frontend may connect
        allowRequest: (req, callback) => callback(null, req.headers.origin === env.FRONTEND_ORIGIN),
        cors: { origin: env.FRONTEND_ORIGIN, credentials: true },
    });

    io.engine.use(cookieParser());

    io.use(async (socket, next) => {
        try {
            const user = await findUserByToken((socket.request as Request).cookies?.accessToken);
            // The room comes from the verified session, never from the browser
            await socket.join(room(user.id));
            next();
        } catch {
            next(new Error("Authentication required"));
        }
    });

    return io;
}

/** Call after the database change is committed. Does nothing when no socket server runs, as in scripts and tests. */
export function sendToUser(userId: number, event: "message" | "appointment" | "notification", data: object = {}) {
    io?.to(room(userId)).emit(event, data);
}
