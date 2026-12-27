export interface MortgageInput {
    price: number;
    downPayment: number;
    annualRatePercent: number;
    years: number;
}

/** Upper bound that rejects typos and keeps the arithmetic exact enough to trust. */
export const MAX_PRICE = 1_000_000_000_000;

/** Returns a list of problems; empty means the input is valid. */
export function validateMortgage({ price, downPayment, annualRatePercent, years }: MortgageInput): string[] {
    const errors: string[] = [];
    if (!(price > 0 && price <= MAX_PRICE)) errors.push("Price must be greater than 0 and at most 1,000,000,000,000.");
    if (!(downPayment >= 0)) errors.push("Down payment cannot be negative or empty.");
    else if (price > 0 && downPayment >= price) errors.push("Down payment must be less than the price.");
    if (!(annualRatePercent >= 0 && annualRatePercent <= 100)) errors.push("Interest rate must be between 0 and 100%.");
    if (!(Number.isInteger(years) && years >= 1 && years <= 50)) errors.push("Term must be a whole number from 1 to 50 years.");
    return errors;
}

/** Standard amortization: M = P·r / (1 − (1 + r)^−n). With 0% interest it is simply P / n. */
export function calculateMortgage(input: MortgageInput) {
    const loanAmount = input.price - input.downPayment;
    const months = input.years * 12;
    const r = input.annualRatePercent / 100 / 12;
    // expm1/log1p compute 1 − (1 + r)^−n without losing precision when the rate is very small.
    const monthlyPayment = r === 0 ? loanAmount / months : (loanAmount * r) / -Math.expm1(-months * Math.log1p(r));
    const totalPaid = monthlyPayment * months;
    return { loanAmount, monthlyPayment, totalPaid, totalInterest: totalPaid - loanAmount };
}
