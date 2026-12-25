import axios from "axios";

/** Shared HTTP client. Sends cookies so it works with cookie-based sessions. */
export const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:5000/api/v1",
    withCredentials: true,
});

function getCsrfToken(): string | null {
    const cookie = document.cookie
        .split("; ")
        .find((item) => item.startsWith("csrfToken="));

    return cookie
        ? decodeURIComponent(cookie.split("=").slice(1).join("="))
        : null;
}

api.interceptors.request.use((config) => {
    const method = (config.method ?? "get").toUpperCase();

    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const csrfToken = getCsrfToken();
        if (csrfToken) {
            config.headers.set("X-CSRF-Token", csrfToken);
        }
    }

    return config;
});

export interface ApiResponse<T> {
    success: true;
    data: T;
    meta?: { page: number; limit: number; total: number; total_pages?: number };
}

export function errorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const message = error.response?.data?.message;
        if (status === 401) return message ?? "Please sign in to continue.";
        if (status === 403) return message ?? "You do not have permission to perform this action.";
        if (status === 409) return message ?? "The requested resource already exists.";
        if (status === 429) return message ?? "Too many requests. Please try again later.";
        if (status === 500) return "A server error occurred. Please try again.";
        return message ?? "Cannot reach the server. Is the API running?";
    }
    return "Something went wrong.";
}
