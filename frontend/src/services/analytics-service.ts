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

/** Admin platform statistics (AQR-64). "Now" figures ignore the date range; "in_period" figures use it. Views are view events. */
export interface PlatformStats {
    period: { from: string; to: string; days: number };
    metric: { views: "view events"; unique_visitors: false; currency: string };
    users: { total: number; customers: number; owners: number; admins: number; suspended: number; new_in_period: number };
    listings: {
        total: number; verified: number; featured_now: number; new_in_period: number;
        by_status: Record<"draft" | "pending" | "approved" | "rejected" | "archived", number>;
    };
    reports: { total: number; open: number; new_in_period: number; by_status: Record<"pending" | "reviewing" | "resolved" | "dismissed", number> };
    subscriptions: {
        active: number; started_in_period: number;
        by_plan: { code: string; name: string; price: number; is_active: boolean; active: number }[];
    };
    payments: { paid_in_period: number; revenue_in_period: number; revenue_all_time: number; pending: number; failed_in_period: number; refunded: number };
    views: { in_period: number; all_time: number };
    daily: { date: string; new_users: number; new_listings: number; views: number; revenue: number }[];
}

export async function getPlatformStats(from?: string, to?: string) {
    return (await api.get<ApiResponse<PlatformStats>>("/admin/analytics", { params: { from, to } })).data.data;
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** The last `days` UTC days, ending today. */
export function lastDays(days: number) {
    const to = new Date();
    return { from: isoDay(new Date(to.getTime() - (days - 1) * 86_400_000)), to: isoDay(to) };
}
