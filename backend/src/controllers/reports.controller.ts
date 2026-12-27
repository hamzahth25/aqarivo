import type { RequestHandler } from "express";

import * as service from "../services/reports.service";
import { createReportBody, listReportsQuery, reportIdParams, updateReportBody } from "../validators/reports.validator";

export const createReport: RequestHandler = async (req, res) => {
    const { propertyId, reason, details } = createReportBody.parse(req.body);
    const report = await service.createReport(req.user!.id, propertyId, reason, details || null);

    res.status(201).json({ success: true, data: report });
};

export const listReports: RequestHandler = async (req, res) => {
    const query = listReportsQuery.parse(req.query);
    const { rows, total } = await service.listReports(query);

    res.json({ success: true, data: rows, meta: { page: query.page, limit: query.limit, total, total_pages: Math.max(1, Math.ceil(total / query.limit)) } });
};

export const updateReport: RequestHandler = async (req, res) => {
    const { id } = reportIdParams.parse(req.params);
    const { status, note } = updateReportBody.parse(req.body);

    res.json({ success: true, data: await service.updateReport(req.user!.id, id, status, note || null) });
};
