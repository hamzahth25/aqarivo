import { AppError } from "../utils/apiResponse";
import {
    findFeaturedProperties,
    findPublicProperties,
    supportsCurrency
} from "../repositories/discovery.repository";
import type { DiscoveryQuery, MapQuery } from "../validators/discovery.validator";

// Enough for any normal area, without sending the whole database
const MAX_MARKERS = 1000;

async function checkCurrency(currency?: string) {
    if (currency && !await supportsCurrency(currency)) {
        throw new AppError(400, "Invalid currency");
    }
}

export async function searchProperties(query: DiscoveryQuery) {
    await checkCurrency(query.currency);
    return findPublicProperties(query);
}

export async function searchMap(query: MapQuery) {
    await checkCurrency(query.currency);
    return findPublicProperties(query, true);
}

// The map shows every match, not only the current page of cards
export async function getMapMarkers(query: MapQuery) {
    const result = await searchMap({ ...query, page: 1, limit: MAX_MARKERS });

    return {
        ...result,
        items: result.items.map(item => ({
            id: item.id,
            title: item.title,
            price: item.price,
            currency: item.currency,
            listing_type: item.listing_type,
            rent_period: item.rent_period,
            latitude: item.latitude,
            longitude: item.longitude
        }))
    };
}

export const getFeaturedProperties = () => findFeaturedProperties(3);
