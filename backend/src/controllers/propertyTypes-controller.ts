import type { RequestHandler } from "express";

import * as service from "../services/propertyTypes-service";
import type { LookupKind } from "../services/propertyTypes-service";
import { idParams } from "../validators/locations-validator";
import { createLookupBody, updateLookupBody } from "../validators/propertyTypes-validator";

/** One set of handlers per lookup (property types, amenities). */
export function lookupHandlers(kind: LookupKind) {
    const list = (admin: boolean): RequestHandler => async (_req, res) => {
        res.json({ success: true, data: await service.listLookup(kind, admin) });
    };
    const create: RequestHandler = async (req, res) => {
        res.status(201).json({ success: true, data: await service.createLookup(kind, createLookupBody.parse(req.body)) });
    };
    const update: RequestHandler = async (req, res) => {
        const { id } = idParams.parse(req.params);
        res.json({ success: true, data: await service.updateLookup(kind, id, updateLookupBody.parse(req.body)) });
    };
    const remove: RequestHandler = async (req, res) => {
        await service.deleteLookup(kind, idParams.parse(req.params).id);
        res.status(204).end();
    };
    return { publicList: list(false), adminList: list(true), create, update, remove };
}
