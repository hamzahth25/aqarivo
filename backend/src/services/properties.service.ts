import type { PoolClient } from "pg";

import { pool } from "../config/database";
import * as repository from "../repositories/properties.repository";
import { AppError } from "../utils/apiResponse";
import type {
    Availability,
    PropertyInput
} from "../validators/properties.validator";

// Run an owner's changes as one unit: all of them are saved, or none
export const ownerTransaction = async <T>(
    ownerId: number,
    operation: (client: PoolClient) => Promise<T>
): Promise<T> => {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        if (!await repository.lockOwner(client, ownerId)) {
            throw new AppError(403, "Forbidden");
        }

        const result = await operation(client);
        await client.query("COMMIT");

        return result;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

const validateReferences = async (client: PoolClient, data: PropertyInput) => {
    const references = await repository.checkPropertyReferences(client, data);

    if (!references.city_exists) {
        throw new AppError(400, "Invalid city");
    }
    if (!references.type_exists) {
        throw new AppError(400, "Invalid property type");
    }
    if (references.amenity_count !== data.amenity_ids.length) {
        throw new AppError(400, "Invalid amenities");
    }
    if (!references.currency_valid) {
        throw new AppError(400, "Invalid currency");
    }
};

export const requireEditableProperty = async (
    client: PoolClient,
    propertyId: number,
    ownerId: number
) => {
    const property = await repository.lockOwnedProperty(
        client, propertyId, ownerId
    );

    // Another owner's property also gives 404, so its existence stays private
    if (!property) {
        throw new AppError(404, "Property not found", "NOT_FOUND");
    }
    if (property.status === "archived") {
        throw new AppError(409, "Archived properties cannot be modified", "ARCHIVED");
    }

    return property;
};

export const createProperty = (ownerId: number, data: PropertyInput) =>
    ownerTransaction(ownerId, async client => {
        const limit = await repository.getListingLimit(client, ownerId);

        if (limit === null) {
            throw new AppError(500, "Listing plan is not configured");
        }

        const count = await repository.countOwnerProperties(client, ownerId);

        if (count >= limit) {
            throw new AppError(409, "Property listing limit reached", "LISTING_LIMIT");
        }

        await validateReferences(client, data);

        const property = await repository.insertProperty(client, ownerId, data);
        await repository.replaceAmenities(client, property.id, data.amenity_ids);

        return property;
    });

// Without an owner ID, only public listings are returned
export const getPropertyDetails = async (
    propertyId: number,
    ownerId?: number
) => {
    const property = await repository.findPropertyDetails(propertyId, ownerId);

    if (!property) {
        throw new AppError(404, "Property not found", "NOT_FOUND");
    }

    return property;
};

// For the messages and appointments modules. Call it before a conversation or
// a booking starts. Hidden listings give 404.
export const getContactableProperty = async (
    propertyId: number,
    customerId: number
) => {
    const { id, owner_id, title } = await getPropertyDetails(propertyId);

    if (owner_id === customerId) {
        throw new AppError(409, "This is your own property", "OWN_PROPERTY");
    }

    return { id, owner_id, title } as {
        id: number;
        owner_id: number;
        title: string;
    };
};

export const getOwnerProperties = repository.findOwnerProperties;

export const getOwnerSummary = repository.findOwnerSummary;

export const updateProperty = (
    propertyId: number,
    ownerId: number,
    data: PropertyInput
) =>
    ownerTransaction(ownerId, async client => {
        await requireEditableProperty(client, propertyId, ownerId);
        await validateReferences(client, data);

        const property = await repository.updateProperty(client, propertyId, data);
        await repository.replaceAmenities(client, propertyId, data.amenity_ids);

        return property;
    });

export const changeAvailability = (
    propertyId: number,
    ownerId: number,
    availability: Availability
) =>
    ownerTransaction(ownerId, async client => {
        const property = await requireEditableProperty(
            client, propertyId, ownerId
        );

        const wrongAvailability =
            property.listing_type === "sale" ? "rented" : "sold";

        if (availability === wrongAvailability) {
            throw new AppError(400, "Invalid availability for listing type");
        }
        if (availability !== "available" && property.status !== "approved") {
            throw new AppError(409, "Property must be approved first", "NOT_APPROVED");
        }

        return repository.updateAvailability(client, propertyId, availability);
    });

export const archiveProperty = (propertyId: number, ownerId: number) =>
    ownerTransaction(ownerId, async client => {
        await requireEditableProperty(client, propertyId, ownerId);

        return repository.archiveProperty(client, propertyId);
    });
