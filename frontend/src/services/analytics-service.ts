/** Owner analytics (AQR-63). Every number is a count of view events, never unique visitors. */
import { api, type ApiResponse } from "./api";

export interface DailyViews {
    /** UTC day, YYYY-MM-DD. */
    date: string;
    views: number;
}

export interface ListingViews {
    id: number;
    title: string;
    status: string;
    availability: string;
    views_period: number;
    views_total: number;
    last_viewed_at: string | null;
}

export interface OwnerAnalytics {
    period: { days: number; from: string; to: string };
    metric: { name: "views"; counts: "view events"; unique_visitors: false };
    property: { id: number; title: string } | null;
    totals: { views_period: number; views_all_time: number; listings: number };
    daily: DailyViews[];
    listings: ListingViews[];
}

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

export async function getOwnerAnalytics(days: Period, propertyId?: number) {
    const params = { days, ...(propertyId ? { property_id: propertyId } : {}) };
    return (await api.get<ApiResponse<OwnerAnalytics>>("/owner/analytics", { params })).data.data;
}
