/** Mirrors database/seeds/001_reference_data.sql until the plans API exists (AQR-57). */
export interface Plan {
    code: string;
    name: string;
    description: string;
    priceUsd: number;
    listingLimit: number;
    featuredLimit: number;
}

export const seededPlans: Plan[] = [
    { code: "free", name: "Free", description: "Get started and list your property on AQARIVO.", priceUsd: 0, listingLimit: 3, featuredLimit: 0 },
    { code: "premium", name: "Premium", description: "Greater exposure and more tools for serious owners.", priceUsd: 19, listingLimit: 15, featuredLimit: 3 },
    { code: "agency", name: "Agency", description: "A complete solution for real estate agencies and larger portfolios.", priceUsd: 49, listingLimit: 50, featuredLimit: 10 },
];
