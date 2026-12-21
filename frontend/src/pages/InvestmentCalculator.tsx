import { useState } from "react";

import DashboardLayout, { Notice } from "../components/layout/DashboardLayout";
import { formatMoney } from "../services/admin-service";
import { calculateInvestment, validateInvestment } from "../utils/investmentCalculator";

const FIELDS = [
    ["purchasePrice", "Purchase price"], ["upfrontCosts", "Upfront costs (fees, repairs)"],
    ["monthlyRent", "Monthly rent"], ["annualExpenses", "Annual expenses"],
] as const;

type Values = Record<(typeof FIELDS)[number][0], string>;

function Scenario({ name, currency, initial }: { name: string; currency: string; initial: Values }) {
    const [values, setValues] = useState(initial);
    const toNumber = (v: string) => (v.trim() === "" ? NaN : Number(v));
    const input = {
        purchasePrice: toNumber(values.purchasePrice), upfrontCosts: toNumber(values.upfrontCosts),
        monthlyRent: toNumber(values.monthlyRent), annualExpenses: toNumber(values.annualExpenses),
    };
    const errors = validateInvestment(input);
    const r = errors.length ? null : calculateInvestment(input);

    return (
        <section className="rounded border border-line p-5" aria-label={name}>
            <h2 className="mb-3 font-serif text-xl font-bold">{name}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
                {FIELDS.map(([key, label]) => (
                    <label key={key} className="block text-sm font-medium">
                        {label}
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
                            ["Gross yield (annual rent ÷ price)", `${r.grossYieldPercent.toFixed(2)}%`],
                            ["Net yield (net income ÷ price)", `${r.netYieldPercent.toFixed(2)}%`],
                            ["ROI (net income ÷ total invested)", `${r.roiPercent.toFixed(2)}%`],
                            ["Net annual income", formatMoney(r.netAnnualIncome, currency)],
                            ["Payback period", r.paybackYears === null ? "Never at these numbers" : `${r.paybackYears.toFixed(1)} years`],
                        ].map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>
                        ))}
                    </dl>
                )}
            </div>
        </section>
    );
}

export default function InvestmentCalculator() {
    const [currency, setCurrency] = useState("USD");

    return (
        <DashboardLayout role="customer" title="Investment Calculator" subtitle="Estimate rental yield and compare two scenarios.">
            <label className="mb-4 block max-w-40 text-sm font-medium">
                Currency (both scenarios)
                <select className="field mt-1" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    {["USD", "AED", "SAR", "QAR", "JOD", "EGP"].map((c) => <option key={c}>{c}</option>)}
                </select>
            </label>
            <div className="grid gap-5 xl:grid-cols-2">
                <Scenario name="Scenario A" currency={currency} initial={{ purchasePrice: "200000", upfrontCosts: "10000", monthlyRent: "1200", annualExpenses: "2400" }} />
                <Scenario name="Scenario B" currency={currency} initial={{ purchasePrice: "350000", upfrontCosts: "20000", monthlyRent: "2300", annualExpenses: "5000" }} />
            </div>
            <p className="mt-4 text-xs text-muted">Assumes full occupancy and fixed rent and expenses. Excludes financing, taxes and price changes. These are estimates, not guarantees or financial advice.</p>
        </DashboardLayout>
    );
}
