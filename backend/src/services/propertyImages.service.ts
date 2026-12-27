import * as repository from "../repositories/propertyImages.repository";
import type { ImageType } from "../repositories/propertyImages.repository";
import { resetReview } from "../repositories/properties.repository";
import { AppError } from "../utils/apiResponse";
import { ownerTransaction, requireEditableProperty } from "./properties.service";
import * as storage from "./storage.service";
import { assertListingQuota } from "./subscriptions-service";

const MAX_IMAGES = 20;

// A leftover file is harmless, so a failed cleanup must not fail the request
const removeFileSafely = async (key: string) => {
    try {
        await storage.removeImage(key);
    } catch {
        console.error("Image cleanup failed", key);
    }
};

export const addImage = async (
    ownerId: number,
    propertyId: number,
    buffer: Buffer,
    imageType: ImageType
) => {
    const processed = await storage.processImage(buffer, imageType);
    let savedKey: string | undefined;

    try {
        return await ownerTransaction(ownerId, async client => {
            await requireEditableProperty(client, propertyId, ownerId);

            const images = await repository.listImages(client, propertyId);

            if (images.length >= MAX_IMAGES) {
                throw new AppError(409, "Maximum 20 images per property", "IMAGE_LIMIT");
            }

            // The first normal photo becomes the cover automatically
            const isCover =
                imageType === "standard" &&
                !images.some(image => image.is_cover);

            const lastImage = images.at(-1);
            const sortOrder = lastImage ? lastImage.sort_order + 1 : 0;

            const saved = await storage.saveImage(processed);
            savedKey = saved.key;

            const image = await repository.insertImage(
                client,
                propertyId,
                saved.url,
                saved.key,
                imageType,
                sortOrder,
                isCover
            );

            await resetReview(client, propertyId, "draft");

            return image;
        });
    } catch (error) {
        // The database rolls back by itself, but the saved file does not
        if (savedKey) await removeFileSafely(savedKey);
        throw error;
    }
};

export const changeCover = (
    ownerId: number,
    propertyId: number,
    imageId: number
) =>
    ownerTransaction(ownerId, async client => {
        await requireEditableProperty(client, propertyId, ownerId);

        const images = await repository.listImages(client, propertyId);
        const image = images.find(item => item.id === imageId);

        if (!image) {
            throw new AppError(404, "Image not found", "NOT_FOUND");
        }
        if (image.image_type !== "standard") {
            throw new AppError(400, "Panorama cannot be used as cover");
        }

        if (!image.is_cover) {
            await repository.setCoverImage(client, propertyId, imageId);
            await resetReview(client, propertyId, "draft");
        }

        return { id: imageId, is_cover: true };
    });

export const reorderImages = (
    ownerId: number,
    propertyId: number,
    imageIds: number[]
) =>
    ownerTransaction(ownerId, async client => {
        await requireEditableProperty(client, propertyId, ownerId);

        const images = await repository.listImages(client, propertyId);
        const requestedIds = new Set(imageIds);

        // The request must contain every image exactly once
        const isComplete =
            imageIds.length === images.length &&
            requestedIds.size === images.length &&
            images.every(image => requestedIds.has(image.id));

        if (!isComplete) {
            throw new AppError(400, "Invalid image order");
        }

        await repository.setImageOrder(client, propertyId, imageIds);
        await resetReview(client, propertyId, "draft");

        return { image_ids: imageIds };
    });

export const removePropertyImage = async (
    ownerId: number,
    propertyId: number,
    imageId: number
) => {
    const fileKey = await ownerTransaction(ownerId, async client => {
        await requireEditableProperty(client, propertyId, ownerId);

        const images = await repository.listImages(client, propertyId);
        const image = images.find(item => item.id === imageId);

        if (!image) {
            throw new AppError(404, "Image not found", "NOT_FOUND");
        }

        await repository.deleteImage(client, propertyId, imageId);

        const remaining = images.filter(item => item.id !== imageId);
        const newCover = remaining.find(item => item.image_type === "standard");

        if (image.is_cover && newCover) {
            await repository.setCoverImage(client, propertyId, newCover.id);
        }

        await repository.setImageOrder(
            client,
            propertyId,
            remaining.map(item => item.id)
        );
        await resetReview(client, propertyId, "draft");

        return image.public_id;
    });

    // Delete the file only after the database change is saved
    await removeFileSafely(fileKey);
};

export const submitForReview = (ownerId: number, propertyId: number) =>
    ownerTransaction(ownerId, async client => {
        const property = await requireEditableProperty(
            client, propertyId, ownerId
        );

        if (!["draft", "rejected"].includes(property.status)) {
            throw new AppError(409, "Property cannot be submitted", "INVALID_TRANSITION");
        }
        if (property.availability !== "available") {
            throw new AppError(409, "Property must be available", "NOT_AVAILABLE");
        }

        const images = await repository.listImages(client, propertyId);
        const cover = images.find(image => image.is_cover);

        if (!cover || !await storage.imageExists(cover.public_id)) {
            throw new AppError(400, "A valid cover image is required", "COVER_REQUIRED");
        }
        if (!property.has_coordinates) {
            throw new AppError(400, "Property coordinates are required", "LOCATION_REQUIRED");
        }

        // Drafts are free. A listing uses the plan's quota from the moment it is submitted.
        await assertListingQuota(client, ownerId);

        return resetReview(client, propertyId, "pending");
    });
