import { z } from "zod";

/** Keep in step with REPORT_REASONS in frontend/src/services/reports.service.ts. */
export const REPORT_REASONS = [
    "Misleading information",
    "Fake or duplicate listing",
    "Wrong price",
    "Property not available",
    "Inappropriate content",
] as const;

export const REPORT_STATUSES = ["pending", "reviewing", "resolved", "dismissed"] as const;

const id = z.number().int().positive().max(2_147_483_647);

export const createReportBody = z.object({
    propertyId: id,
    reason: z.enum(REPORT_REASONS),
    details: z.string().trim().max(1000).optional(),
});

export const listReportsQuery = z.object({
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(REPORT_STATUSES).optional(),
});

export const reportIdParams = z.object({
    id: z.coerce.number().int().positive().max(2_147_483_647),
});

export const updateReportBody = z.object({
    status: z.enum(["reviewing", "resolved", "dismissed"]),
    note: z.string().trim().max(1000).optional(),
});
