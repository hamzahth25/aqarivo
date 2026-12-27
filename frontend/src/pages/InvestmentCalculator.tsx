import { useState } from "react";

import { useText } from "../api";
import DashboardLayout, { Notice } from "../components/layout/DashboardLayout";
import {
    calculateInvestment, compareScenarios, validateInvestment, type InvestmentResult,
} from "../utils/investmentCalculator";

const FIELDS = [
    ["purchasePrice", "Purchase price"], ["upfrontCosts", "Upfront costs (fees, repairs)"],
    ["monthlyRent", "Monthly rent"], ["annualExpenses", "Annual expenses"],
] as const;

type Values = Record<(typeof FIELDS)[number][0], string>;

const money = (amount: number, currency: string) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "code" }).format(amount);

const FORMULAS = [
    ["Gross yield", "annual rent ÷ purchase price × 100"],
    ["Net yield", "(annual rent − annual expenses) ÷ purchase price × 100"],
    ["ROI", "(annual rent − annual expenses) ÷ (purchase price + upfront costs) × 100"],
    ["Payback period", "(purchase price + upfront costs) ÷ net annual income"],
] as const;

// Empty boxes count as invalid, not as zero.
const toNumber = (v: string) => (v.trim() === "" ? NaN : Number(v));

function useScenario(initial: Values) {
    const [values, setValues] = useState(initial);
    const input = {
        purchasePrice: toNumber(values.purchasePrice), upfrontCosts: toNumber(values.upfrontCosts),
        monthlyRent: toNumber(values.monthlyRent), annualExpenses: toNumber(values.annualExpenses),
    };
    const errors = validateInvestment(input);
    const result = errors.length ? null : calculateInvestment(input);
    return { values, setValues, errors, result };
}

type ScenarioState = ReturnType<typeof useScenario>;

function Scenario({ name, currency, state }: { name: string; currency: string; state: ScenarioState }) {
    const text = useText();
    const { values, setValues, errors, result: r } = state;
    return (
        <section className="rounded border border-line p-5" aria-label={text(name)}>
            <h2 className="mb-3 font-serif text-xl font-bold">{text(name)}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
                {FIELDS.map(([key, label]) => (
                    <label key={key} className="block text-sm font-medium">
                        {text(label)}
                        <input type="number" inputMode="decimal" min="0" step="any" className="field mt-1" value={values[key]}
                            onChange={(e) => setValues({ ...values, [key]: e.target.value })} />
                    </label>
                ))}
            </div>
            <div aria-live="polite" className="mt-4">
                {errors.map((error) => <Notice key={error} tone="error">{error}</Notice>)}
                {r && (
                    <dl className="space-y-2 border-t border-line pt-4 text-sm">
                        {[
                            ["Gross yield", `${r.grossYieldPercent.toFixed(2)}%`],
                            ["Net yield", `${r.netYieldPercent.toFixed(2)}%`],
                            ["ROI", `${r.roiPercent.toFixed(2)}%`],
                            ["Net annual income", money(r.netAnnualIncome, currency)],
                            ["Payback period", r.paybackYears === null ? text("Never at these numbers") : text("{{years}} years", { years: r.paybackYears.toFixed(1) })],
                        ].map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-3"><dt>{text(label)}</dt><dd className="font-semibold">{value}</dd></div>
                        ))}
                    </dl>
                )}
            </div>
        </section>
    );
}

function Comparison({ a, b }: { a: InvestmentResult | null; b: InvestmentResult | null }) {
    const text = useText();
    if (!a || !b) return <Notice tone="info">{text("Fix the inputs above to see the comparison.")}</Notice>;
    const line = (metric: "netYieldPercent" | "roiPercent", label: string) => {
        const winner = compareScenarios(a, b, metric);
        const outcome = winner === "tie" ? text("Both scenarios are equal") : text("Scenario {{name}} is higher", { name: winner });
        return <li key={metric}>{text(label)}: {outcome} (A {a[metric].toFixed(2)}%, B {b[metric].toFixed(2)}%).</li>;
    };
    return (
        <section className="mt-5 rounded border border-line p-5" aria-label={text("Comparison")}>
            <h2 className="mb-2 font-serif text-xl font-bold">{text("Comparison")}</h2>
            <ul className="list-disc space-y-1 ps-5 text-sm">
                {line("netYieldPercent", "Net yield")}
                {line("roiPercent", "ROI")}
            </ul>
        </section>
    );
}

export default function InvestmentCalculator() {
    const text = useText();
    const [currency, setCurrency] = useState("USD");
    const a = useScenario({ purchasePrice: "200000", upfrontCosts: "10000", monthlyRent: "1200", annualExpenses: "2400" });
    const b = useScenario({ purchasePrice: "350000", upfrontCosts: "20000", monthlyRent: "2300", annualExpenses: "5000" });

    return (
        <DashboardLayout role="customer" title="Investment Calculator" subtitle="Estimate rental yield and compare two scenarios.">
            <label className="mb-4 block max-w-40 text-sm font-medium">
                {text("Currency (both scenarios)")}
                <select className="field mt-1" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    {["USD", "AED", "SAR", "QAR", "JOD", "EGP"].map((c) => <option key={c}>{c}</option>)}
                </select>
            </label>
            <p className="mb-4 text-xs text-muted">{text("Both scenarios use the same currency, so the comparison is like for like.")}</p>
            <div className="grid gap-5 xl:grid-cols-2">
                <Scenario name="Scenario A" currency={currency} state={a} />
                <Scenario name="Scenario B" currency={currency} state={b} />
            </div>
            <Comparison a={a.result} b={b.result} />
            <section className="mt-5 rounded border border-line p-5" aria-label={text("How it is calculated")}>
                <h2 className="mb-2 font-serif text-xl font-bold">{text("How it is calculated")}</h2>
                <ul className="space-y-1 text-sm">
                    {FORMULAS.map(([label, formula]) => <li key={label}><strong>{text(label)}</strong> = {text(formula)}</li>)}
                </ul>
            </section>
            <p className="mt-4 text-xs text-muted">{text("Assumes full occupancy and fixed rent and expenses. Excludes financing, taxes and price changes. These are estimates, not guarantees or financial advice.")}</p>
        </DashboardLayout>
    );
}
