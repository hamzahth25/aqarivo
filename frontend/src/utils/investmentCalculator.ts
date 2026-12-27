export interface InvestmentInput {
    purchasePrice: number;
    upfrontCosts: number;
    monthlyRent: number;
    annualExpenses: number;
}

/** Upper bound for any money input; keeps results finite and meaningful. */
export const MAX_AMOUNT = 1e12;

const FIELD_LABELS: [keyof InvestmentInput, string][] = [
    ["upfrontCosts", "Upfront costs"],
    ["monthlyRent", "Monthly rent"],
    ["annualExpenses", "Annual expenses"],
];

export function validateInvestment(input: InvestmentInput): string[] {
    const errors: string[] = [];
    const { purchasePrice } = input;
    if (!Number.isFinite(purchasePrice) || purchasePrice <= 0) errors.push("Purchase price must be greater than 0.");
    else if (purchasePrice > MAX_AMOUNT) errors.push("Purchase price is too large.");
    for (const [key, label] of FIELD_LABELS) {
        const value = input[key];
        if (!Number.isFinite(value) || value < 0) errors.push(`${label} cannot be negative or empty.`);
        else if (value > MAX_AMOUNT) errors.push(`${label} is too large.`);
    }
    return errors;
}

export function calculateInvestment(input: InvestmentInput) {
    const totalInvested = input.purchasePrice + input.upfrontCosts;
    const annualRent = input.monthlyRent * 12;
    const netAnnualIncome = annualRent - input.annualExpenses;
    return {
        totalInvested,
        annualRent,
        netAnnualIncome,
        grossYieldPercent: (annualRent / input.purchasePrice) * 100,
        netYieldPercent: (netAnnualIncome / input.purchasePrice) * 100,
        roiPercent: (netAnnualIncome / totalInvested) * 100,
        /** null when the property never pays itself back. */
        paybackYears: netAnnualIncome > 0 ? totalInvested / netAnnualIncome : null,
    };
}

export type InvestmentResult = ReturnType<typeof calculateInvestment>;

/** Which scenario has the higher metric; "tie" when equal at 2 decimals. */
export function compareScenarios(a: InvestmentResult, b: InvestmentResult, metric: "netYieldPercent" | "roiPercent"): "A" | "B" | "tie" {
    const x = Math.round(a[metric] * 100), y = Math.round(b[metric] * 100);
    return x === y ? "tie" : x > y ? "A" : "B";
}
