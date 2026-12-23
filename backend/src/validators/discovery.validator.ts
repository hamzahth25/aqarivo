import { z } from "zod";

import {
    areaText,
    idParamSchema,
    paginationFields,
    priceText
} from "./common.validator";

const roomCount = z.string()
    .regex(/^\d{1,5}$/)
    .transform(Number)
    .pipe(z.number().max(32767));

// Turns "1,2,2" into [1, 2]
const amenityIds = z.string()
    .max(1099)
    .transform(value => value.split(","))
    .pipe(z.array(idParamSchema).max(100))
    .transform(ids => [...new Set(ids)]);

// Padded text compares correctly without rounding large prices
function isRangeReversed(min?: string, max?: string) {
    if (!min || !max) return false;

    const pad = (value: string) => {
        const [whole, decimals = ""] = value.split(".");
        return whole.padStart(13, "0") + decimals.padEnd(3, "0");
    };

    return pad(min) > pad(max);
}

export const discoverySchema = z.strictObject({
    ...paginationFields,
    q: z.string().trim().min(1).max(120).regex(/^[^\x00]+$/).optional(),
    country_id: idParamSchema.optional(),
    city_id: idParamSchema.optional(),
    property_type_id: idParamSchema.optional(),
    listing_type: z.enum(["sale", "rent"]).optional(),
    rent_period: z.enum(["monthly", "yearly"]).optional(),
    currency: z.string().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
    min_price: priceText.optional(),
    max_price: priceText.optional(),
    min_area: areaText.optional(),
    max_area: areaText.optional(),
    min_bedrooms: roomCount.optional(),
    max_bedrooms: roomCount.optional(),
    min_bathrooms: roomCount.optional(),
    max_bathrooms: roomCount.optional(),
    amenity_ids: amenityIds.optional(),
    verified: z.enum(["true", "false"]).optional(),
    sort: z.enum([
        "newest", "oldest", "price_asc", "price_desc", "area_asc", "area_desc"
    ]).default("newest")
}).superRefine((query, ctx) => {
    function invalid(field: string, message: string) {
        ctx.addIssue({ code: "custom", path: [field], message });
    }

    if (query.rent_period && query.listing_type !== "rent") {
        invalid("rent_period", "Specify listing_type=rent for a rental period");
    }

    // Prices are comparable only within one currency and one kind of payment
    const comparesPrices =
        query.min_price || query.max_price || query.sort.startsWith("price_");

    if (comparesPrices) {
        if (!query.currency) {
            invalid("currency", "Price comparisons require a currency");
        }
        if (!query.listing_type) {
            invalid("listing_type", "Specify sale or rent for price comparisons");
        }
        if (query.listing_type === "rent" && !query.rent_period) {
            invalid("rent_period", "Rental price comparisons require a rental period");
        }
    }

    if (isRangeReversed(query.min_price, query.max_price)) {
        invalid("max_price", "Invalid price range");
    }
    if (isRangeReversed(query.min_area, query.max_area)) {
        invalid("max_area", "Invalid area range");
    }
    if ((query.min_bedrooms ?? 0) > (query.max_bedrooms ?? Infinity)) {
        invalid("max_bedrooms", "Invalid bedroom range");
    }
    if ((query.min_bathrooms ?? 0) > (query.max_bathrooms ?? Infinity)) {
        invalid("max_bathrooms", "Invalid bathroom range");
    }
});

export const smartSearchSchema = discoverySchema.safeExtend({
    q: discoverySchema.shape.q.unwrap()
        .regex(/^[^\x00-\x1f\x7f]+$/, "Use a single line of text")
});

const coordinate = (max: number) => z.string()
    .regex(/^-?\d{1,3}(\.\d+)?$/)
    .transform(Number)
    .pipe(z.number().min(-max).max(max))
    .optional();

export const mapSchema = discoverySchema.safeExtend({
    south: coordinate(90),
    north: coordinate(90),
    west: coordinate(180),
    east: coordinate(180)
}).refine(({ south, north, west, east }) => {
    const bounds = [south, north, west, east];
    if (bounds.every(value => value === undefined)) return true;

    return south !== undefined && north !== undefined && south < north &&
        west !== undefined && east !== undefined && west < east;
}, "Provide all four bounds with south < north and west < east");

export type DiscoveryQuery = z.infer<typeof discoverySchema>;
export type SmartSearchQuery = z.infer<typeof smartSearchSchema>;
export type MapQuery = z.infer<typeof mapSchema>;
