import { describe, expect, it } from "vitest";

import {
    MAX_AMOUNT, calculateInvestment, compareScenarios, validateInvestment, type InvestmentInput,
} from "../src/utils/investmentCalculator";

const base: InvestmentInput = { purchasePrice: 200000, upfrontCosts: 10000, monthlyRent: 1200, annualExpenses: 2400 };

describe("validateInvestment", () => {
    it("accepts valid input", () => expect(validateInvestment(base)).toEqual([]));
    it("accepts zero rent, costs and expenses", () =>
        expect(validateInvestment({ ...base, upfrontCosts: 0, monthlyRent: 0, annualExpenses: 0 })).toEqual([]));
    it("rejects zero or negative price", () => {
        expect(validateInvestment({ ...base, purchasePrice: 0 })).toHaveLength(1);
        expect(validateInvestment({ ...base, purchasePrice: -5 })).toHaveLength(1);
    });
    it.each(["upfrontCosts", "monthlyRent", "annualExpenses"] as const)("rejects negative %s", (key) =>
        expect(validateInvestment({ ...base, [key]: -1 })).toHaveLength(1));
    it.each(["purchasePrice", "upfrontCosts", "monthlyRent", "annualExpenses"] as const)("rejects NaN and Infinity in %s", (key) => {
        expect(validateInvestment({ ...base, [key]: NaN })).toHaveLength(1);
        expect(validateInvestment({ ...base, [key]: Infinity })).toHaveLength(1);
    });
    it.each(["purchasePrice", "upfrontCosts", "monthlyRent", "annualExpenses"] as const)("rejects huge %s", (key) =>
        expect(validateInvestment({ ...base, [key]: MAX_AMOUNT * 10 })).toHaveLength(1));
    it("reports every problem at once", () =>
        expect(validateInvestment({ purchasePrice: 0, upfrontCosts: -1, monthlyRent: NaN, annualExpenses: -1 })).toHaveLength(4));
});

describe("calculateInvestment", () => {
    it("computes the documented formulas", () => {
        const r = calculateInvestment(base);
        expect(r.totalInvested).toBe(210000);
        expect(r.annualRent).toBe(14400);
        expect(r.netAnnualIncome).toBe(12000);
        expect(r.grossYieldPercent).toBeCloseTo(7.2, 6);
        expect(r.netYieldPercent).toBeCloseTo(6, 6);
        expect(r.roiPercent).toBeCloseTo(5.7142857, 5);
        expect(r.paybackYears).toBeCloseTo(17.5, 6);
    });
    it("gives negative income and no payback when expenses exceed rent", () => {
        const r = calculateInvestment({ ...base, annualExpenses: 20000 });
        expect(r.netAnnualIncome).toBe(-5600);
        expect(r.netYieldPercent).toBeLessThan(0);
        expect(r.paybackYears).toBeNull();
    });
    it("gives no payback when income is exactly zero", () =>
        expect(calculateInvestment({ ...base, annualExpenses: 14400 }).paybackYears).toBeNull());
    it("stays finite at the upper bound", () => {
        const r = calculateInvestment({ purchasePrice: MAX_AMOUNT, upfrontCosts: MAX_AMOUNT, monthlyRent: MAX_AMOUNT, annualExpenses: MAX_AMOUNT });
        expect(Object.values(r).every((v) => v === null || Number.isFinite(v))).toBe(true);
    });
});

describe("compareScenarios", () => {
    const a = calculateInvestment(base);
    const b = calculateInvestment({ purchasePrice: 350000, upfrontCosts: 20000, monthlyRent: 2300, annualExpenses: 5000 });
    it("picks the higher metric", () => {
        expect(compareScenarios(a, b, "netYieldPercent")).toBe("B");
        expect(compareScenarios(b, a, "netYieldPercent")).toBe("A");
        expect(compareScenarios(a, b, "roiPercent")).toBe("B");
    });
    it("reports a tie for identical scenarios", () => expect(compareScenarios(a, a, "roiPercent")).toBe("tie"));
});
