import type { RequestHandler } from "express";

import * as service from "../services/locations-service";
import {
    createCityBody, createCountryBody, idParams, listCitiesQuery, updateCityBody, updateCountryBody,
} from "../validators/locations-validator";

// Public lists have no usage counts; the admin lists do (the route decides).
const list = (admin: boolean) => ({
    countries: (async (_req, res) => {
        res.json({ success: true, data: await service.listCountries(admin) });
    }) as RequestHandler,
    cities: (async (req, res) => {
        const { countryId } = listCitiesQuery.parse(req.query);
        res.json({ success: true, data: await service.listCities(countryId, admin) });
    }) as RequestHandler,
});

export const publicList = list(false);
export const adminList = list(true);

export const createCountry: RequestHandler = async (req, res) => {
    res.status(201).json({ success: true, data: await service.createCountry(createCountryBody.parse(req.body)) });
};

export const updateCountry: RequestHandler = async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json({ success: true, data: await service.updateCountry(id, updateCountryBody.parse(req.body)) });
};

export const deleteCountry: RequestHandler = async (req, res) => {
    await service.deleteCountry(idParams.parse(req.params).id);
    res.status(204).end();
};

export const createCity: RequestHandler = async (req, res) => {
    const { countryId, nameEn, nameAr } = createCityBody.parse(req.body);
    res.status(201).json({ success: true, data: await service.createCity(countryId, nameEn, nameAr) });
};

export const updateCity: RequestHandler = async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json({ success: true, data: await service.updateCity(id, updateCityBody.parse(req.body)) });
};

export const deleteCity: RequestHandler = async (req, res) => {
    await service.deleteCity(idParams.parse(req.params).id);
    res.status(204).end();
};
