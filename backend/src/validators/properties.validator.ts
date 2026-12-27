import { z } from "zod";

import { areaText, idSchema, priceText } from "./common.validator";

const isPositive = (value: string) => Number(value) > 0;

export const propertySchema = z.object({
    city_id: idSchema,
    property_type_id: idSchema,

    title: z.string().trim().min(3).max(180),
    description: z.string().trim().min(10).max(10000),

    listing_type: z.enum(["sale", "rent"]),
    rent_period: z.enum(["monthly", "yearly"])
        .nullable()
        .default(null),

    price: priceText.refine(isPositive, "Price must be greater than zero"),
    currency: z.string().trim().toUpperCase()
        .regex(/^[A-Z]{3}$/),

    area_sqm: areaText.refine(isPositive, "Area must be greater than zero"),

    bedrooms: z.number().int().min(0).max(32767)
        .nullable().default(null),

    bathrooms: z.number().int().min(0).max(32767)
        .nullable().default(null),

    address: z.string().trim().min(3).max(1000),

    latitude: z.number().min(-90).max(90)
        .nullable().default(null),

    longitude: z.number().min(-180).max(180)
        .nullable().default(null),

    amenity_ids: z.array(idSchema)
        .max(100)
        .default([])
        .transform(ids => [...new Set(ids)])

}).strict().superRefine((data, ctx) => {

    // Rental listings require a rental period
    if (
        data.listing_type === "rent" &&
        data.rent_period === null
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["rent_period"],
            message: "Rental period is required"
        });
    }

    // Properties for sale cannot have a rental period
    if (
        data.listing_type === "sale" &&
        data.rent_period !== null
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["rent_period"],
            message: "Sale listings cannot have a rental period"
        });
    }

    // Coordinates must be provided together
    if (
        (data.latitude === null) !==
        (data.longitude === null)
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["latitude"],
            message: "Both coordinates must be provided"
        });
    }
});

export const availabilitySchema = z.object({
    availability: z.enum([
        "available",
        "sold",
        "rented"
    ])
}).strict();

export type PropertyInput = z.infer<typeof propertySchema>;

export type Availability = z.infer<
    typeof availabilitySchema
>["availability"];
