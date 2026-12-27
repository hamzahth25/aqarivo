/** Property reports API (AQR-55). */
import { api, type ApiResponse } from "./api";

export type ReportStatus = "pending" | "reviewing" | "resolved" | "dismissed";

export interface Report {
    id: number;
    reason: string;
    details: string | null;
    status: ReportStatus;
    resolution_note: string | null;
    created_at: string;
    property_id: number;
    property_title: string;
    property_status: string;
    reporter_name: string;
    reporter_email: string;
}

/** Keep in step with REPORT_REASONS in backend/src/validators/reports.validator.ts. */
export const REPORT_REASONS = [
    "Misleading information",
    "Fake or duplicate listing",
    "Wrong price",
    "Property not available",
    "Inappropriate content",
];

export async function submitReport(propertyId: number, report: { reason: string; details: string }) {
    await api.post("/reports", { propertyId, ...report });
}

export async function listReports(params: { status?: ReportStatus; page?: number; limit?: number }) {
    return (await api.get<ApiResponse<Report[]>>("/admin/reports", { params })).data;
}

export async function updateReport(id: number, status: "reviewing" | "resolved" | "dismissed", note?: string) {
    await api.patch(`/admin/reports/${id}`, { status, note: note || undefined });
}
