import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import argon2 from "argon2";

import { pool } from "../config/database";
import { AppError } from "../utils/apiResponse";

export interface ProfileInput {
    full_name?: string;
    email?: string;
    phone?: string | null;
    business_name?: string | null;
}

export async function getProfile(userId: number) {
    const { rows } = await pool.query(
        `SELECT id, full_name, email, phone, avatar_url, business_name,
                role, status, created_at, updated_at
         FROM users
         WHERE id = $1`,
        [userId]
    );

    const user = rows[0];
    if (!user) throw new AppError(401, "Authentication required", "UNAUTHENTICATED");
    return user;
}

export async function updateProfile(userId: number, input: ProfileInput) {
    const fields = Object.entries(input).filter(([, value]) => value !== undefined);
    if (fields.length === 0) {
        throw new AppError(400, "At least one profile field is required", "INVALID_PROFILE");
    }

    const setClause = fields.map(([column], index) => {
        return `${column} = $${index + 1}`;
    }).join(", ");

    const values = fields.map(([, value]) => value);

    try {
        const { rows } = await pool.query(
            `UPDATE users
             SET ${setClause}, updated_at = now()
             WHERE id = $${values.length + 1}
             RETURNING id, full_name, email, phone, avatar_url, business_name,
                       role, status, created_at, updated_at`,
            [...values, userId]
        );
        return rows[0];
    } catch (error) {
        if ((error as { code?: string }).code === "23505") {
            throw new AppError(409, "This email is already in use", "EMAIL_ALREADY_EXISTS");
        }
        throw error;
    }
}

export async function changePassword(
    userId: number,
    currentPassword: string,
    newPassword: string
) {
    const { rows } = await pool.query<{ password_hash: string }>(
        "SELECT password_hash FROM users WHERE id = $1",
        [userId]
    );
    const user = rows[0];
    if (!user) throw new AppError(401, "Authentication required", "UNAUTHENTICATED");

    const valid = await argon2.verify(user.password_hash, currentPassword);
    if (!valid) {
        throw new AppError(401, "Current password is incorrect", "INVALID_CURRENT_PASSWORD");
    }

    const samePassword = await argon2.verify(user.password_hash, newPassword);
    if (samePassword) {
        throw new AppError(400, "New password must be different", "PASSWORD_UNCHANGED");
    }

    const passwordHash = await argon2.hash(newPassword);
    await pool.query(
        "UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2",
        [passwordHash, userId]
    );
}

export function detectImageType(buffer: Buffer): "jpeg" | "png" | "webp" | null {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return "jpeg";
    }
    if (buffer.length >= 8
        && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        return "png";
    }
    if (buffer.length >= 12
        && buffer.subarray(0, 4).toString("ascii") === "RIFF"
        && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
        return "webp";
    }
    return null;
}

export async function saveAvatar(userId: number, buffer: Buffer) {
    const imageType = detectImageType(buffer);
    if (!imageType) {
        throw new AppError(400, "Only JPEG, PNG and WebP images are allowed", "INVALID_AVATAR_TYPE");
    }

    const extension = imageType === "jpeg" ? "jpg" : imageType;
    const filename = `${randomBytes(16).toString("hex")}.${extension}`;
    const directory = path.resolve(__dirname, "../../uploads/avatars");
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, filename), buffer, { flag: "wx", mode: 0o600 });

    const avatarUrl = `/uploads/avatars/${filename}`;

    const previous = await pool.query<{ avatar_url: string | null }>(
        "SELECT avatar_url FROM users WHERE id = $1",
        [userId]
    );
    const oldAvatar = previous.rows[0]?.avatar_url;

    let rows;
    try {
        const result = await pool.query(
            `UPDATE users
             SET avatar_url = $1, updated_at = now()
             WHERE id = $2
             RETURNING id, full_name, email, phone, avatar_url, business_name,
                       role, status, created_at, updated_at`,
            [avatarUrl, userId]
        );
        rows = result.rows;
    } catch (error) {
        await unlink(path.join(directory, filename)).catch(() => undefined);
        throw error;
    }

    if (oldAvatar && oldAvatar.startsWith("/uploads/avatars/")) {
        const oldFilename = path.basename(oldAvatar);
        try {
            if (oldFilename !== filename) {
                await unlink(path.join(directory, oldFilename));
            }
        } catch {
            // A missing old avatar should not fail the successful upload.
        }
    }

    return rows[0];
}
