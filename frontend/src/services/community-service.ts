/** Favorites, saved searches, viewings, messages and notifications. */
import type { Card } from "../api";
import { api, type ApiResponse } from "./api";

export type AppointmentStatus = "pending" | "confirmed" | "rejected" | "cancelled" | "completed";

export interface SavedSearch {
    id: number;
    name: string;
    filters: Record<string, string>;
    alerts_enabled: boolean;
    created_at: string;
}

export interface Appointment {
    id: number;
    property_id: number;
    title: string;
    city_name_en: string;
    city_name_ar: string;
    starts_at: string;
    ends_at: string;
    status: AppointmentStatus;
    note: string | null;
    other_name: string;
}

export interface Conversation {
    id: number;
    property_id: number;
    title: string;
    other_name: string;
    can_reply: boolean;
    last_message: string | null;
    last_activity: string;
    unread: number;
}

export interface Message {
    id: number;
    body: string;
    sender_id: number;
    read_at: string | null;
    created_at: string;
}

export interface AppNotification {
    id: number;
    type: string;
    title: string;
    body: string;
    payload: { propertyId?: number; conversationId?: number };
    read_at: string | null;
    created_at: string;
}

export interface Unread {
    notifications: number;
    messages: number;
}

async function get<T>(path: string) {
    return (await api.get<ApiResponse<T>>(path)).data.data;
}

export const getFavorites = () => get<Card[]>("/favorites");
export const getFavoriteIds = () => get<number[]>("/favorites/ids");
export const addFavorite = (id: number) => api.put(`/favorites/${id}`);
export const removeFavorite = (id: number) => api.delete(`/favorites/${id}`);

export const getSavedSearches = () => get<SavedSearch[]>("/saved-searches");
export const saveSearch = (name: string, filters: Record<string, string>) => api.post("/saved-searches", { name, filters });
export const setSearchAlerts = (id: number, enabled: boolean) => api.patch(`/saved-searches/${id}`, { alerts_enabled: enabled });
export const deleteSearch = (id: number) => api.delete(`/saved-searches/${id}`);

export const getAppointments = () => get<Appointment[]>("/appointments");
export const requestAppointment = (propertyId: number, startsAt: string, note: string) =>
    api.post("/appointments", { property_id: propertyId, starts_at: startsAt, note });
export const setAppointmentStatus = (id: number, status: AppointmentStatus) => api.patch(`/appointments/${id}`, { status });

export const getConversations = () => get<Conversation[]>("/conversations");
export async function startConversation(propertyId: number) {
    const response = await api.post<ApiResponse<{ id: number }>>("/conversations", { property_id: propertyId });
    return response.data.data.id;
}
export const getMessages = (id: number, limit: number, before?: number) =>
    get<Message[]>(`/conversations/${id}/messages?limit=${limit}${before ? `&before=${before}` : ""}`);
export const sendMessage = (id: number, body: string) => api.post(`/conversations/${id}/messages`, { body });
export const markConversationRead = (id: number) => api.patch(`/conversations/${id}/read`);

export async function getNotifications(page: number) {
    const response = await api.get<ApiResponse<AppNotification[]>>(`/notifications?page=${page}&limit=20`);
    return { items: response.data.data, meta: response.data.meta! };
}
export const getUnread = () => get<Unread>("/notifications/unread");
export const markNotificationRead = (id: number) => api.patch(`/notifications/${id}`);
export const markAllNotificationsRead = () => api.patch("/notifications");
