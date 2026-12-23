import { api, type ApiResponse } from "./api";

export type PropertyStatus = "draft" | "pending" | "approved" | "rejected" | "archived";
export type ModerationAction = "approve" | "reject" | "verify" | "unverify" | "archive";

export interface AdminUser {
    id: number;
    full_name: string;
    email: string;
    role: "customer" | "owner" | "admin";
    status: "active" | "suspended";
    created_at: string;
}

export interface AdminProperty {
    id: number;
    title: string;
    price: string;
    currency: string;
    status: PropertyStatus;
    verified_at: string | null;
    created_at: string;
    city_en: string;
    country_en: string;
    property_type: string;
}

export interface AdminPropertyDetail extends AdminProperty {
    description: string;
    address: string;
    area_sqm: string;
    owner_name: string;
    owner_email: string;
    images: { id: number; image_url: string }[];
}

export async function listUsers(params: { page?: number; limit?: number; role?: string; status?: string; q?: string }) {
    return (await api.get<ApiResponse<AdminUser[]>>("/admin/users", { params })).data;
}

export async function setUserStatus(id: number, status: AdminUser["status"]) {
    await api.patch(`/admin/users/${id}/status`, { status });
}

export async function listProperties(params: { status?: PropertyStatus; page?: number; limit?: number; q?: string }) {
    return (await api.get<ApiResponse<AdminProperty[]>>("/admin/properties", { params })).data;
}

export async function getProperty(id: number) {
    return (await api.get<ApiResponse<AdminPropertyDetail>>(`/admin/properties/${id}`)).data.data;
}

export async function moderateProperty(id: number, action: ModerationAction, note?: string) {
    await api.patch(`/admin/properties/${id}/moderation`, { action, note: note || undefined });
}

export const formatMoney = (amount: number | string, currency: string) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(amount));

export const formatDate = (value: string) =>
    new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));

/** Reference data (AQR-56): countries, cities, property types and amenities. */
export type ReferenceKind = "countries" | "cities" | "property-types" | "amenities";

export interface ReferenceRow {
    id: number;
    name_en: string;
    name_ar: string;
    /** Countries only. */
    code?: string;
    currency?: string;
    /** Cities only. */
    country_id?: number;
    /** Property types and amenities. */
    slug?: string;
    /** How many records depend on this row; above 0 it cannot be deleted. */
    usage_count: number;
}

export async function listReference(kind: ReferenceKind) {
    return (await api.get<ApiResponse<ReferenceRow[]>>(`/admin/${kind}`)).data.data;
}

export async function saveReference(kind: ReferenceKind, body: Record<string, string | number>, id?: number) {
    if (id) await api.patch(`/admin/${kind}/${id}`, body);
    else await api.post(`/admin/${kind}`, body);
}

export async function deleteReference(kind: ReferenceKind, id: number) {
    await api.delete(`/admin/${kind}/${id}`);
}
