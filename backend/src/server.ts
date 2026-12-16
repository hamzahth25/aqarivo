import { createServer } from "node:http";

import app from "./app";
import { env } from "./config/env";
import { pool } from "./config/database";

const server = createServer(app);

server.listen(env.PORT, () => {
    console.log(
        `AQARIVO API running on http://localhost:${env.PORT}`
    );
});

function shutdown() {
    server.close(async () => {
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