import { api, type ApiResponse } from "./api";
import type { AuthUser } from "./auth-service";

export interface ProfileInput {
    full_name?: string;
    email?: string;
    phone?: string | null;
    business_name?: string | null;
}

export async function getProfile(): Promise<AuthUser> {
    const response = await api.get<ApiResponse<AuthUser>>("/profile");
    return response.data.data;
}

export async function updateProfile(input: ProfileInput): Promise<AuthUser> {
    const response = await api.patch<ApiResponse<AuthUser>>("/profile", input);
    return response.data.data;
}

export async function changePassword(input: {
    current_password: string;
    new_password: string;
    confirm_password: string;
}): Promise<void> {
    await api.patch("/profile/password", input);
}

export async function uploadAvatar(file: File): Promise<AuthUser> {
    const form = new FormData();
    form.append("avatar", file);
    const response = await api.post<ApiResponse<AuthUser>>("/profile/avatar", form);
    return response.data.data;
}

export function avatarUrl(value: string | null | undefined): string | null {
    if (!value) return null;
    if (/^https?:\/\//i.test(value)) return value;

    const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api/v1";
    const origin = apiUrl.replace(/\/api\/v1\/?$/, "");
    return `${origin}${value.startsWith("/") ? value : `/${value}`}`;
}
