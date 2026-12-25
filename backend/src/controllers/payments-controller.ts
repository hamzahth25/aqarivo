import type { RequestHandler } from "express";

import * as service from "../services/payments-service";
import { adminPaymentsQuery, checkoutBody, listPaymentsQuery } from "../validators/payments-validator";

export const checkout: RequestHandler = async (req, res) => {
    const { planId } = checkoutBody.parse(req.body);
    res.status(201).json({ success: true, data: await service.createCheckout(req.user!.id, planId) });
};

/** Stripe calls this, not a browser. The body is the raw bytes; the signature header proves who sent it. */
export const webhook: RequestHandler = async (req, res) => {
    await service.handleWebhook(req.body, req.get("stripe-signature"));
    res.json({ received: true });
};

export const listMine: RequestHandler = async (req, res) => {
    const { page, limit } = listPaymentsQuery.parse(req.query);
    const { rows, total } = await service.listPayments(req.user!.id, page, limit);
    res.json({ success: true, data: rows, meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) } });
};

export const listAll: RequestHandler = async (req, res) => {
    const { page, limit, status } = adminPaymentsQuery.parse(req.query);
    const { rows, total } = await service.listAllPayments(page, limit, status);
    res.set("Cache-Control", "private, no-store");
    res.json({ success: true, data: rows, meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) } });
};
