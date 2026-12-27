import { describe, expect, it } from "vitest";

import { MAX_PRICE, calculateMortgage, validateMortgage, type MortgageInput } from "../src/utils/mortgageCalculator";

const loan = (price: number, downPayment: number, annualRatePercent: number, years: number): MortgageInput =>
    ({ price, downPayment, annualRatePercent, years });

describe("calculateMortgage", () => {
    it.each([
        [loan(200_000, 0, 6, 20), 1432.86],
        [loan(100_000, 0, 5, 30), 536.82],
        [loan(250_000, 50_000, 6, 20), 1432.86],
    ])("matches the known monthly payment for %o", (input, expected) => {
        expect(calculateMortgage(input).monthlyPayment).toBeCloseTo(expected, 2);
    });

    it("subtracts the down payment from the loan", () => {
        expect(calculateMortgage(loan(250_000, 50_000, 6, 20)).loanAmount).toBe(200_000);
    });

    it("divides the loan evenly when the interest rate is zero", () => {
        const result = calculateMortgage(loan(120_000, 0, 0, 10));

        expect(result.monthlyPayment).toBe(1000);
        expect(result.totalInterest).toBe(0);
    });

    it("stays accurate when the interest rate is tiny", () => {
        expect(calculateMortgage(loan(200_000, 0, 1e-12, 20)).monthlyPayment).toBeCloseTo(200_000 / 240, 2);
    });

    // Independent of the formula: paying the instalment month by month must clear the loan.
    it.each([
        loan(500_000, 100_000, 7.5, 25),
        loan(90_000, 0, 100, 1),
        loan(MAX_PRICE, 0, 4, 50),
    ])("repays the whole loan for %o", (input) => {
        const { monthlyPayment, loanAmount, totalPaid, totalInterest } = calculateMortgage(input);
        let balance = loanAmount;
        for (let month = 0; month < input.years * 12; month++) {
            balance = balance * (1 + input.annualRatePercent / 1200) - monthlyPayment;
        }

        expect(balance / loanAmount).toBeCloseTo(0, 6);
        expect(totalPaid - loanAmount).toBeCloseTo(totalInterest, 2);
    });
});

describe("validateMortgage", () => {
    it("accepts valid input, including zero interest and no down payment", () => {
        expect(validateMortgage(loan(1000, 0, 0, 1))).toEqual([]);
    });

    it.each([
        ["zero price", loan(0, 0, 5, 10)],
        ["negative price", loan(-1, 0, 5, 10)],
        ["empty price", loan(NaN, 0, 5, 10)],
        ["infinite price", loan(Infinity, 0, 5, 10)],
        ["price above the limit", loan(MAX_PRICE * 2, 0, 5, 10)],
        ["negative down payment", loan(100, -1, 5, 10)],
        ["down payment equal to the price", loan(100, 100, 5, 10)],
        ["empty down payment", loan(100, NaN, 5, 10)],
        ["negative rate", loan(100, 0, -1, 10)],
        ["rate above 100%", loan(100, 0, 101, 10)],
        ["empty rate", loan(100, 0, NaN, 10)],
        ["zero years", loan(100, 0, 5, 0)],
        ["more than 50 years", loan(100, 0, 5, 51)],
        ["part of a year", loan(100, 0, 5, 2.5)],
        ["empty term", loan(100, 0, 5, NaN)],
    ])("rejects %s", (_name, input) => {
        expect(validateMortgage(input).length).toBeGreaterThan(0);
    });
});
