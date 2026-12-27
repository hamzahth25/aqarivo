import { createServer } from "node:http";

import app from "./app";
import { env } from "./config/env";
import { pool } from "./config/database";
import { attachRealtime } from "./realtime/socket";

const server = createServer(app);
const io = attachRealtime(server);

server.listen(env.PORT, () => {
    console.log(
        `AQARIVO API running on http://localhost:${env.PORT}`
    );
});

function shutdown() {
    // Also closes the HTTP server, after disconnecting open live-update connections
    void io.close(async () => {
        try {
            await pool.end();
            process.exit(0);
        } catch {
            process.exit(1);
        }
    });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);