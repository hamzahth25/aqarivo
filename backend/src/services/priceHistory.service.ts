import { AppError } from "../utils/apiResponse";
import { findPriceHistory } from "../repositories/priceHistory.repository";

export const getPriceHistory = async (
    propertyId: number,
    ownerId?: number
) => {
    const history = await findPriceHistory(propertyId, ownerId);

    if (!history) {
        throw new AppError(404, "Property not found", "NOT_FOUND");
    }

    return history;
};
