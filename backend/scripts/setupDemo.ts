// Fills the empty "aqarivo_demo" database. See docs/DEMO.md.
import { readFile } from "node:fs/promises";
import path from "node:path";
import argon2 from "argon2";
import sharp from "sharp";

import { pool } from "../src/config/database";
import { env } from "../src/config/env";
import { processImage, saveImage } from "../src/services/storage.service";

// Public on purpose: it works only in the local demo database
const DEMO_PASSWORD = "aqarivo-demo-only";

const SQL_FILES = [
    "migrations/001_initial_schema.sql",
    "migrations/002_create_refresh_tokens.sql",
    "seeds/001_reference_data.sql",
    "demo/demo_data.sql"
];

// Never touch the normal database or the normal photo folder
async function checkSafety() {
    if (env.POSTGRES_DB !== "aqarivo_demo") {
        throw new Error("Set POSTGRES_DB to aqarivo_demo first");
    }
    if (!process.env.LOCAL_STORAGE_DIR?.includes("demo")) {
        throw new Error("Set LOCAL_STORAGE_DIR to storage/demo first");
    }

    const { rows } = await pool.query("SELECT to_regclass('users') AS users_table");
    if (rows[0].users_table) {
        throw new Error("The demo database is not empty. Delete and create it again");
    }
}

// Simple drawings, so the demo needs no copyrighted photos
function drawPhoto(hue: number) {
    const windows = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(index => {
        const x = 470 + (index % 3) * 100;
        const y = 280 + Math.floor(index / 3) * 130;
        return `<rect x="${x}" y="${y}" width="60" height="80" fill="#fdf3d8"/>`;
    }).join("");

    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800">
        <rect width="1200" height="800" fill="hsl(${hue}, 45%, 82%)"/>
        <circle cx="980" cy="170" r="70" fill="#fff6d6"/>
        <rect y="680" width="1200" height="120" fill="hsl(${hue}, 20%, 55%)"/>
        <rect x="420" y="220" width="360" height="460" fill="hsl(${hue}, 30%, 38%)"/>
        ${windows}
    </svg>`;
}

function drawPanorama() {
    const buildings = Array.from({ length: 16 }, (_, index) => {
        const height = 160 + (index % 4) * 70;
        return `<rect x="${index * 128 + 14}" y="${620 - height}" width="100"
            height="${height}" fill="hsl(${200 + index * 5}, 25%, 42%)"/>`;
    }).join("");

    return `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="1024">
        <rect width="2048" height="1024" fill="#bcd9e6"/>
        ${buildings}
        <rect y="620" width="2048" height="404" fill="#c9b48d"/>
    </svg>`;
}

async function addPhoto(
    propertyId: number,
    svg: string,
    type: "standard" | "panorama",
    order: number
) {
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const { key, url } = await saveImage(await processImage(png, type));

    await pool.query(
        `INSERT INTO property_images
            (property_id, image_url, public_id, image_type, sort_order, is_cover)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [propertyId, url, key, type, order, order === 0]
    );
}

async function main() {
    await checkSafety();

    for (const file of SQL_FILES) {
        const sql = await readFile(path.join(__dirname, "../../database", file), "utf8");
        await pool.query(sql);
    }

    await pool.query(
        "UPDATE users SET password_hash = $1",
        [await argon2.hash(DEMO_PASSWORD)]
    );

    const { rows } = await pool.query<{ id: number }>("SELECT id FROM properties ORDER BY id");

    for (const { id } of rows) {
        await addPhoto(id, drawPhoto(id * 47 % 360), "standard", 0);
        await addPhoto(id, drawPhoto((id * 47 + 40) % 360), "standard", 1);

        // Some listings have no tour, to show the empty message
        if (id % 3 === 1) await addPhoto(id, drawPanorama(), "panorama", 2);
    }

    console.log(`Demo ready: ${rows.length} listings`);
    console.log("Sign in as agency@, owner@, customer@ or reviewer@example.test");
    console.log(`Password: ${DEMO_PASSWORD}`);
}

main()
    .catch(error => {
        console.error("Demo setup stopped:", error.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
