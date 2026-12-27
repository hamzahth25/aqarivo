const { execFileSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { once } = require("node:events");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");

const docker = (...args) => execFileSync("docker", args, { encoding: "utf8" }).trim();

// Sign in the way the login endpoint does: an accessToken cookie and a CSRF token bound to it.
// The real authenticate and csrfProtection middlewares check both.
exports.signIn = (user) => {
    const jwt = require("jsonwebtoken");
    const { generateCsrfToken } = require("../src/utils/csrf.ts");
    const accessToken = jwt.sign({ id: user.id, sub: String(user.id), role: user.role },
        process.env.JWT_SECRET, { expiresIn: "15m" });
    const csrfToken = generateCsrfToken(accessToken);
    return { cookie: "accessToken=" + accessToken + "; csrfToken=" + csrfToken, csrfToken };
};

// Start the real API on a temporary database and upload folder.
// The developer's .env file, database and uploads are never used.
exports.startTestServer = async () => {
    const uploads = mkdtempSync(join(tmpdir(), "aqarivo-test-"));
    let container, pool, server;

    async function stop() {
        try {
            server?.closeAllConnections();
            server?.close();
            await pool?.end();
        } finally {
            if (container) docker("stop", container);
            rmSync(uploads, { recursive: true, force: true });
        }
    }

    try {
        process.env.POSTGRES_PASSWORD = randomUUID();
        container = docker("run", "--rm", "-d", "-p", "127.0.0.1::5432",
            "--tmpfs", "/var/lib/postgresql/data", "-e", "POSTGRES_PASSWORD", "postgres:17-alpine");
        const port = docker("port", container, "5432/tcp").match(/^127\.0\.0\.1:(\d+)$/)[1];

        Object.assign(process.env, {
            DOTENV_CONFIG_PATH: "tests/.no-env", NODE_ENV: "test", PORT: "3000",
            FRONTEND_ORIGIN: "http://localhost:5173", JWT_SECRET: randomUUID(), CSRF_SECRET: randomUUID() + randomUUID(),
            DB_HOST: "127.0.0.1", DB_PORT: port, POSTGRES_DB: "postgres", POSTGRES_USER: "postgres",
            LOCAL_STORAGE_DIR: uploads
        });

        // Tests must never use a real AI key
        delete process.env.GEMINI_API_KEY;
        delete process.env.GEMINI_MODEL;

        require("tsx/cjs");
        pool = require("../src/config/database.ts").pool;

        for (let attempt = 0; ; attempt++) {
            try {
                await pool.query("SELECT 1");
                break;
            } catch (error) {
                if (attempt === 60) throw error;
                await delay(500);
            }
        }

        for (const file of ["migrations/001_initial_schema", "migrations/002_create_refresh_tokens", "seeds/001_reference_data"]) {
            await pool.query(readFileSync("../database/" + file + ".sql", "utf8"));
        }

        server = require("../src/app.ts").default.listen(0, "127.0.0.1");
        await once(server, "listening");

        // Live updates, as in server.ts
        require("../src/realtime/socket.ts").attachRealtime(server);

        const url = "http://127.0.0.1:" + server.address().port + "/api/v1";
        return { pool, url, uploads, stop };
    } catch (error) {
        await stop();
        throw error;
    }
};
