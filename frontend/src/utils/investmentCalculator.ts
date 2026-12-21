export interface InvestmentInput {
    purchasePrice: number;
    upfrontCosts: number;
    monthlyRent: number;
    annualExpenses: number;
}

export function validateInvestment({ purchasePrice, upfrontCosts, monthlyRent, annualExpenses }: InvestmentInput): string[] {
    const errors: string[] = [];
    if (!(purchasePrice > 0)) errors.push("Purchase price must be greater than 0.");
    if (!(upfrontCosts >= 0)) errors.push("Upfront costs cannot be negative or empty.");
    if (!(monthlyRent >= 0)) errors.push("Monthly rent cannot be negative or empty.");
    if (!(annualExpenses >= 0)) errors.push("Annual expenses cannot be negative or empty.");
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
