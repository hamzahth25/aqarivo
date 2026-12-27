/** Subscription plans and the owner's limits (AQR-57). */
import { api, type ApiResponse } from "./api";

export interface Plan {
    id: number;
    code: string;
    name: string;
    nameAr: string;
    description: string;
    priceUsd: number;
    durationDays: number;
    listingLimit: number;
    featuredLimit: number;
    isActive: boolean;
    /** Admin list only: owners on this plan right now. */
    subscriberCount?: number;
}

interface PlanRow {
    id: number; code: string; name_en: string; name_ar: string; price: number; duration_days: number;
    listing_limit: number; featured_limit: number; is_active: boolean; subscriber_count?: number;
}

const DESCRIPTIONS: Record<string, string> = {
    free: "Get started and list your property on AQARIVO.",
    premium: "Greater exposure and more tools for serious owners.",
    agency: "A complete solution for real estate agencies and larger portfolios.",
};

const toPlan = (r: PlanRow): Plan => ({
    id: r.id, code: r.code, name: r.name_en, nameAr: r.name_ar,
    description: DESCRIPTIONS[r.code] ?? `${r.duration_days}-day plan.`,
    priceUsd: r.price, durationDays: r.duration_days, listingLimit: r.listing_limit, featuredLimit: r.featured_limit,
    isActive: r.is_active, subscriberCount: r.subscriber_count,
});

export interface MySubscription {
    plan: { code: string; name: string };
    ends_at: string | null;
    limits: { listings: number; featured: number };
    usage: { listings: number; featured: number };
    remaining: { listings: number; featured: number };
}

export type PlanInput = Pick<Plan, "name" | "nameAr" | "priceUsd" | "durationDays" | "listingLimit" | "featuredLimit" | "isActive">;

export async function listPlans() {
    return (await api.get<ApiResponse<PlanRow[]>>("/subscription-plans")).data.data.map(toPlan);
}

export async function listAllPlans() {
    return (await api.get<ApiResponse<PlanRow[]>>("/admin/subscription-plans")).data.data.map(toPlan);
}

export async function getMySubscription() {
    return (await api.get<ApiResponse<MySubscription>>("/subscriptions/me")).data.data;
}

/** The code is only sent when creating; it never changes afterwards. */
export async function savePlan(input: PlanInput, existing?: { id: number } | { code: string }) {
    const body = {
        nameEn: input.name, nameAr: input.nameAr, price: input.priceUsd, durationDays: input.durationDays,
        listingLimit: input.listingLimit, featuredLimit: input.featuredLimit, isActive: input.isActive,
    };
    if (existing && "id" in existing) await api.patch(`/admin/subscription-plans/${existing.id}`, body);
    else await api.post("/admin/subscription-plans", { ...body, code: (existing as { code: string }).code });
}
