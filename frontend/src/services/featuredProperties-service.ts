/** Featured (promoted) listings for owners (AQR-62). The server enforces eligibility, quota and expiry. */
import { api, type ApiResponse } from "./api";

export interface FeaturedListing {
    id: number;
    title: string;
    price: number;
    currency: string;
    availability: "available" | "sold" | "rented";
    featured_until: string | null;
    is_featured: boolean;
    city_en: string;
}

export interface FeaturedQuota {
    plan: { code: string; name: string };
    limit: number;
    used: number;
    remaining: number;
    ends_at: string | null;
    /** The longest a new promotion may run right now. 0 means none can be started. */
    max_days: number;
}

export interface FeaturedOverview {
    quota: FeaturedQuota;
    listings: FeaturedListing[];
}

/** Lengths the owner can pick from; the server rejects anything above the plan's allowance. */
export const PROMOTION_DAYS = [3, 7, 14, 30];

export async function getFeaturedOverview() {
    return (await api.get<ApiResponse<FeaturedOverview>>("/featured-properties/mine")).data.data;
}

export async function featureListing(propertyId: number, days: number) {
    await api.post("/featured-properties", { propertyId, days });
}

export async function unfeatureListing(propertyId: number) {
    await api.delete(`/featured-properties/${propertyId}`);
}
