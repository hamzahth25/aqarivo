/**
 * Prepares the database on deployment (AQR-67). Safe to run on every start:
 * the schema is created only in an empty database, and the seed skips rows that already exist.
 *
 * ADMIN_EMAIL (optional) turns an account that has ALREADY registered into an admin.
 * No account or password is ever created here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { pool } from "../config/database";

// Two levels above src/scripts (or dist/scripts) is the backend folder; the SQL files are beside it.
const database = path.resolve(__dirname, "../../../database");
const sql = (file: string) => readFileSync(path.join(database, file), "utf-8");

export async function setupDatabase(adminEmail = process.env.ADMIN_EMAIL) {
    const { rows } = await pool.query<{ exists: boolean }>("SELECT to_regclass('public.users') IS NOT NULL AS exists");
    if (rows[0].exists) {
        console.log("Database: schema already there.");
    } else {
        await pool.query(sql("migrations/001_initial_schema.sql"));
        console.log("Database: schema created.");
    }
    await pool.query(sql("seeds/001_reference_data.sql"));
    console.log("Database: reference data is in place.");

    const email = adminEmail?.trim().toLowerCase();
    if (!email) return;
    const result = await pool.query("UPDATE users SET role = 'admin' WHERE email = $1", [email]);
    console.log(result.rowCount ? "Database: the ADMIN_EMAIL account is an admin." : "Database: no account has ADMIN_EMAIL yet. Register it, then restart.");
}

if (require.main === module) {
    setupDatabase()
        .then(() => pool.end())
        .catch((error) => {
            console.error("Database setup failed:", error.message);
            process.exit(1);
        });
}
