import path from "node:path";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, rm, access } from "node:fs/promises";
import sharp from "sharp";

import { AppError } from "../utils/apiResponse";

const storageDirectory = () => path.resolve(
    process.env.LOCAL_STORAGE_DIR?.trim() ||
    path.join(process.cwd(), "uploads", "properties")
);

// "small" is a light copy for cards and thumbnails
export type ImageSize = "full" | "small";

const SMALL_WIDTH = 640;

// Prevent path traversal and invalid file names
export const getStoragePath = (
    key: string,
    size: ImageSize = "full"
): string => {
    if (!/^[a-f0-9-]{36}\.webp$/.test(key)) {
        throw new AppError(404, "Image not found", "NOT_FOUND");
    }

    const fileName = size === "small"
        ? key.replace(".webp", "-small.webp")
        : key;

    return path.join(storageDirectory(), fileName);
};

// Validate the image contents and optimize the file
export const processImage = async (
    buffer: Buffer,
    imageType: "standard" | "panorama"
) => {
    try {
        const image = sharp(buffer, {
            limitInputPixels: 40_000_000,
            failOn: "error"
        });

        const metadata = await image.metadata();

        if (
            !metadata.format ||
            !["jpeg", "png", "webp"].includes(metadata.format) ||
            !metadata.width ||
            !metadata.height ||
            (metadata.pages ?? 1) > 1
        ) {
            throw new AppError(
                400,
                "Unsupported image format"
            );
        }

        if (imageType === "panorama") {
            if (
                metadata.width !== metadata.height * 2 ||
                metadata.width < 1024 ||
                (metadata.orientation ?? 1) !== 1
            ) {
                throw new AppError(
                    400,
                    "Panorama must have a valid 2:1 aspect ratio"
                );
            }
        }

        const maxWidth =
            imageType === "panorama" ? 4096 : 1920;

        const full = await image
            .rotate()
            .resize({
                width: maxWidth,
                height: maxWidth,
                fit: "inside",
                withoutEnlargement: true
            })
            .webp({ quality: 85 })
            .toBuffer();

        const small = await sharp(full)
            .resize({ width: SMALL_WIDTH, withoutEnlargement: true })
            .webp({ quality: 75 })
            .toBuffer();

        return { full, small };

    } catch (error) {
        if (error instanceof AppError) throw error;

        throw new AppError(400, "Invalid image file");
    }
};

export type ProcessedImage = Awaited<ReturnType<typeof processImage>>;

export const removeImage = async (key: string) => {
    await rm(getStoragePath(key), { force: true });
    await rm(getStoragePath(key, "small"), { force: true });
};

// Save both sizes under one new random name
export const saveImage = async ({ full, small }: ProcessedImage) => {
    await mkdir(storageDirectory(), { recursive: true });

    const key = `${randomUUID()}.webp`;

    try {
        await writeFile(getStoragePath(key), full, { flag: "wx" });
        await writeFile(getStoragePath(key, "small"), small, { flag: "wx" });
    } catch (error) {
        await removeImage(key);
        throw error;
    }

    return { key, url: `/api/v1/media/${key}` };
};

export const imageExists = async (key: string, size: ImageSize = "full") => {
    try {
        await access(getStoragePath(key, size));
        return true;
    } catch {
        return false;
    }
};
