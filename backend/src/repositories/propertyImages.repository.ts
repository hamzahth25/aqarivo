import { pool } from "../config/database";
import type { PoolClient } from "pg";

import { PUBLIC_LISTING } from "./propertyVisibility";

export type ImageType = "standard" | "panorama";

export interface PropertyImage {
    id: number;
    property_id: number;
    image_url: string;
    public_id: string;
    image_type: ImageType;
    sort_order: number;
    is_cover: boolean;
}

// Retrieve all images belonging to a property
export const listImages = async (
    client: PoolClient,
    propertyId: number
) => {
    const result = await client.query<PropertyImage>(
        `SELECT id, property_id, image_url,
                public_id, image_type, sort_order, is_cover
         FROM property_images
         WHERE property_id = $1
         ORDER BY sort_order, id`,
        [propertyId]
    );

    return result.rows;
};

// Store image metadata
export const insertImage = async (
    client: PoolClient,
    propertyId: number,
    url: string,
    key: string,
    imageType: ImageType,
    sortOrder: number,
    isCover: boolean
) => {
    const result = await client.query<PropertyImage>(
        `INSERT INTO property_images (
            property_id,
            image_url,
            public_id,
            image_type,
            sort_order,
            is_cover
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
            propertyId,
            url,
            key,
            imageType,
            sortOrder,
            isCover
        ]
    );

    return result.rows[0];
};

// Change the cover without violating the unique index
export const setCoverImage = async (
    client: PoolClient,
    propertyId: number,
    imageId: number
) => {
    await client.query(
        `UPDATE property_images
         SET is_cover = false
         WHERE property_id = $1 AND is_cover = true`,
        [propertyId]
    );

    await client.query(
        `UPDATE property_images
         SET is_cover = true
         WHERE property_id = $1
           AND id = $2
           AND image_type = 'standard'`,
        [propertyId, imageId]
    );
};

// Update image order in one SQL operation
export const setImageOrder = async (
    client: PoolClient,
    propertyId: number,
    imageIds: number[]
) => {
    await client.query(
        `UPDATE property_images pi
         SET sort_order = (x.position - 1)::smallint
         FROM UNNEST($2::integer[])
              WITH ORDINALITY AS x(id, position)
         WHERE pi.property_id = $1
           AND pi.id = x.id`,
        [propertyId, imageIds]
    );
};

export const deleteImage = async (
    client: PoolClient,
    propertyId: number,
    imageId: number
) => {
    await client.query(
        `DELETE FROM property_images
         WHERE property_id = $1 AND id = $2`,
        [propertyId, imageId]
    );
};

export interface MediaAccess {
    public_id: string;
    owner_id: number;
    is_public: boolean;
}

// Determine whether an image can be accessed publicly
export const findMediaAccess = async (key: string) => {
    const result = await pool.query<MediaAccess>(
        `SELECT
            pi.public_id,
            p.owner_id,
            (${PUBLIC_LISTING}) AS is_public

         FROM property_images pi
         JOIN properties p ON p.id = pi.property_id
         JOIN users u ON u.id = p.owner_id
         WHERE pi.public_id = $1`,
        [key]
    );

    return result.rows[0];
};
