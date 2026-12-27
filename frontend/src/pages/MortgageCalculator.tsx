import { useState } from "react";

import { useText } from "../api";
import DashboardLayout, { Notice } from "../components/layout/DashboardLayout";
import { calculateMortgage, validateMortgage } from "../utils/mortgageCalculator";

const FIELDS = [
    ["price", "Property price"], ["downPayment", "Down payment"],
    ["annualRatePercent", "Interest rate (% per year)"], ["years", "Term (years)"],
] as const;

/** Shows the currency code and that currency's own decimals (e.g. 3 for KWD). */
const money = (amount: number, currency: string) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "code" }).format(amount);

export default function MortgageCalculator() {
    const text = useText();
    const [values, setValues] = useState({ price: "250000", downPayment: "50000", annualRatePercent: "6", years: "20" });
    const [currency, setCurrency] = useState("USD");

    // An empty box must count as invalid, not as zero.
    const toNumber = (v: string) => (v.trim() === "" ? NaN : Number(v));
    const input = {
        price: toNumber(values.price), downPayment: toNumber(values.downPayment),
        annualRatePercent: toNumber(values.annualRatePercent), years: toNumber(values.years),
    };
    const errors = validateMortgage(input);
    const result = errors.length ? null : calculateMortgage(input);

    return (
        <DashboardLayout role="customer" title="Mortgage Calculator" subtitle="Estimate your monthly repayment.">
            <div className="grid gap-5 lg:grid-cols-2">
                <form className="space-y-3 rounded border border-line p-5" onSubmit={(e) => e.preventDefault()}>
                    <label className="block text-sm font-medium">
                        {text("Currency")}
                        <select className="field mt-1" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                            {["USD", "AED", "SAR", "QAR", "JOD", "EGP", "KWD", "BHD", "OMR", "TRY", "LBP", "IQD", "ILS"].map((c) => <option key={c}>{c}</option>)}
                        </select>
                    </label>
                    {FIELDS.map(([name, label]) => (
                        <label key={name} className="block text-sm font-medium">
                            {text(label)}
                            <input type="number" inputMode="decimal" min="0" step="any" className="field mt-1" value={values[name]}
                                onChange={(e) => setValues({ ...values, [name]: e.target.value })} />
                        </label>
                    ))}
                </form>
                <section aria-live="polite" className="rounded border border-line p-5">
                    {errors.map((error) => <Notice key={error} tone="error">{error}</Notice>)}
                    {result && (
                        <>
                            <p className="text-sm text-muted">{text("Estimated monthly payment")}</p>
                            <p className="font-serif text-4xl font-bold">{money(result.monthlyPayment, currency)}</p>
                            <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
                                <div className="flex justify-between"><dt>{text("Loan amount")}</dt><dd className="font-semibold">{money(result.loanAmount, currency)}</dd></div>
                                <div className="flex justify-between"><dt>{text("Total interest")}</dt><dd className="font-semibold">{money(result.totalInterest, currency)}</dd></div>
                                <div className="flex justify-between"><dt>{text("Total repaid")}</dt><dd className="font-semibold">{money(result.totalPaid, currency)}</dd></div>
                            </dl>
                        </>
                    )}
                    <p className="mt-4 text-xs text-muted">{text("This is an estimate for information only, not a loan offer. Assumes a fixed rate and equal monthly payments. Fees, insurance and taxes are not included.")}</p>
                </section>
            </div>
        </DashboardLayout>
    );
}
