import type { RequestHandler } from "express";

import * as service from "../services/subscriptionPlans-service";
import { createPlanBody, planIdParams, updatePlanBody } from "../validators/subscriptionPlans-validator";

export const listPlans: RequestHandler = async (_req, res) => {
    res.json({ success: true, data: await service.listActivePlans() });
};

export const listAllPlans: RequestHandler = async (_req, res) => {
    res.json({ success: true, data: await service.listAllPlans() });
};

export const createPlan: RequestHandler = async (req, res) => {
    res.status(201).json({ success: true, data: await service.createPlan(createPlanBody.parse(req.body)) });
};

export const updatePlan: RequestHandler = async (req, res) => {
    const { id } = planIdParams.parse(req.params);
    res.json({ success: true, data: await service.updatePlan(id, updatePlanBody.parse(req.body)) });
};
