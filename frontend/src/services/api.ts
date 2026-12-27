import axios from "axios";
import i18n from "i18next";

/** Shared HTTP client. Sends cookies so it works with cookie-based sessions. */
export const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL ?? "/api/v1",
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

/** The API answers in English. Arabic pages explain the common cases themselves. */
const ARABIC_ERRORS: Record<string, string> = {
    ALREADY_REQUESTED: "لديك طلب معاينة مفتوح لهذا العقار.",
    TIME_TAKEN: "توجد معاينة مؤكدة أخرى في هذا الوقت.",
    INVALID_TRANSITION: "لم يعد من الممكن تغيير هذه المعاينة بهذه الطريقة.",
    RECIPIENT_UNAVAILABLE: "هذا الحساب لم يعد متاحاً.",
    SEARCH_LIMIT: "وصلت إلى الحد الأقصى لعمليات البحث المحفوظة.",
    400: "تحقق من البيانات المدخلة.",
    401: "يرجى التحقق من بيانات الدخول أو تسجيل الدخول من جديد.",
    403: "ليست لديك صلاحية لتنفيذ هذا الإجراء.",
    404: "العنصر غير موجود أو لم يعد متاحاً.",
    409: "يتعارض هذا الطلب مع البيانات الحالية.",
    429: "طلبات كثيرة. حاول لاحقاً.",
};

function arabicErrorMessage(error: unknown): string {
    if (!axios.isAxiosError(error)) return "حدث خطأ ما.";
    if (!error.response) return "تعذر الاتصال بالخادم.";
    const { data, status } = error.response;
    return ARABIC_ERRORS[data?.code] ?? ARABIC_ERRORS[status] ?? "حدث خطأ في الخادم. حاول مرة أخرى.";
}

export function errorMessage(error: unknown): string {
    if (i18n.language === "ar") return arabicErrorMessage(error);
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
