import { api, type ApiResponse } from "./api";

export type UserRole = "customer" | "owner" | "admin";

export interface AuthUser {
    id: number;
    full_name: string;
    email: string;
    role: UserRole;
    status: "active" | "suspended";
    created_at?: string;
    updated_at?: string;
    phone?: string | null;
    avatar_url?: string | null;
    business_name?: string | null;
}

export interface RegisterInput {
    full_name: string;
    email: string;
    password: string;
    role: "customer" | "owner";
}

export interface RegisteredUser {
    id: number;
    full_name: string;
    email: string;
    role: "customer" | "owner";
}

export interface LoginUser {
    id: number;
    full_name: string;
    email: string;
    role: UserRole;
}

export async function register(input: RegisterInput): Promise<RegisteredUser> {
    const response = await api.post<ApiResponse<RegisteredUser>>("/auth/register", input);
    return response.data.data;
}

export async function login(email: string, password: string): Promise<LoginUser> {
    const response = await api.post<ApiResponse<LoginUser>>("/auth/login", {
        email,
        password,
    });
    return response.data.data;
}

export async function getCurrentUser(): Promise<AuthUser> {
    const response = await api.get<ApiResponse<AuthUser>>("/auth/me");
    return response.data.data;
}

export async function logout(): Promise<void> {
    await api.post("/auth/logout");
}
