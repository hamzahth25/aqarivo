/** Stripe test-mode checkout and payment history (AQR-61). Card details never reach this app. */
import { api, type ApiResponse } from "./api";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export interface Payment {
    id: number;
    amount: number;
    currency: string;
    status: PaymentStatus;
    paid_at: string | null;
    created_at: string;
    /** Stripe payment or session reference, safe to show. */
    reference: string;
    plan_code: string;
    plan_name: string;
}

export interface PaymentPage {
    rows: Payment[];
    page: number;
    totalPages: number;
}

/** Asks the server to start a payment for a plan; the server decides the amount. Returns the Stripe page to open. */
export async function startCheckout(planId: number) {
    return (await api.post<ApiResponse<{ url: string }>>("/subscriptions/checkout", { planId })).data.data.url;
}

export async function listPayments(page: number, limit = 10): Promise<PaymentPage> {
    const body = (await api.get<ApiResponse<Payment[]> & { meta: { page: number; total_pages: number } }>("/payments", { params: { page, limit } })).data;
    return { rows: body.data, page: body.meta.page, totalPages: body.meta.total_pages };
}

export interface AdminPayment extends Payment {
    owner_id: number;
    owner_name: string;
    owner_email: string;
}

/** Admin: every payment, newest first, optionally one status. */
export async function listAllPayments(page: number, status: PaymentStatus | "", limit = 10): Promise<{ rows: AdminPayment[]; totalPages: number; total: number }> {
    const body = (await api.get<ApiResponse<AdminPayment[]>>("/admin/payments", { params: { page, limit, status: status || undefined } })).data;
    return { rows: body.data, totalPages: body.meta?.total_pages ?? 1, total: body.meta?.total ?? body.data.length };
}

export const formatPayment = (amount: number, currency: string) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "code" }).format(amount);

/** What the owner sees for each status. */
export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
    pending: "awaiting payment", paid: "paid", failed: "failed", refunded: "refunded",
};
