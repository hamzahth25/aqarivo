import type { RequestHandler } from "express";

import * as service from "../services/appointments-service";
import { getIdParam } from "../utils/requestParams";

export const listAppointments: RequestHandler = async (req, res) => {
    res.json({ success: true, data: await service.listAppointments(req.user!.id) });
};

export const requestAppointment: RequestHandler = async (req, res) => {
    res.status(201).json({ success: true, data: await service.requestAppointment(req.user!.id, req.body) });
};

export const changeStatus: RequestHandler = async (req, res) => {
    const id = getIdParam(req);
    await service.changeStatus(req.user!.id, id, req.body.status);
    res.json({ success: true, data: { id, status: req.body.status } });
};
