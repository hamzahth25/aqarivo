import { Building2, Layers, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useText } from "../api";
import SubscriptionCard from "../components/business/SubscriptionCard";
import Button from "../components/common/Button";
import Loading from "../components/common/Loading";
import DashboardLayout, { DataTable, Notice, StatCard, StatusBadge } from "../components/layout/DashboardLayout";
import { errorMessage } from "../services/api";
import { useRequest } from "../hooks/useRequest";
import { PAYMENT_LABEL, formatPayment, listAllPayments, listPayments, startCheckout, type PaymentStatus } from "../services/payments-service";
import {
    getMySubscription, listAllPlans, listPlans, savePlan, type Plan, type PlanInput,
} from "../services/subscriptionPlans-service";

const NUMBER_FIELDS = [
    ["priceUsd", "Price (USD)", "0.01"], ["durationDays", "Duration (days)", "1"],
    ["listingLimit", "Listing limit", "1"], ["featuredLimit", "Featured limit", "1"],
] as const;

/** Admin: create and edit plans. Plans are switched off, never deleted, because subscriptions refer to them. */
function PlanManager() {
    const text = useText();
    const plans = useRequest(listAllPlans, "all-plans");
    const [editing, setEditing] = useState<Plan | "new" | null>(null);
    const [message, setMessage] = useState("");
    const [saving, setSaving] = useState(false);

    async function submit(form: HTMLFormElement) {
        const data = new FormData(form);
        const field = (name: string) => String(data.get(name) ?? "").trim();
        const input: PlanInput = {
            name: field("name"), nameAr: field("nameAr"), priceUsd: Number(field("priceUsd")),
            durationDays: Number(field("durationDays")), listingLimit: Number(field("listingLimit")),
            featuredLimit: Number(field("featuredLimit")), isActive: data.get("isActive") === "on",
        };
        if (!input.name || !input.nameAr) return setMessage("Enter the plan name in English and Arabic.");
        if (field("priceUsd") === "" || !(input.priceUsd >= 0)) return setMessage("Price must be 0 or more.");
        if (!Number.isInteger(input.durationDays) || input.durationDays < 1) return setMessage("Duration must be at least 1 day.");
        if (!Number.isInteger(input.listingLimit) || input.listingLimit < 1) return setMessage("Listing limit must be at least 1.");
        if (!Number.isInteger(input.featuredLimit) || input.featuredLimit < 0) return setMessage("Featured limit cannot be negative.");
        if (input.featuredLimit > input.listingLimit) return setMessage("Featured placements cannot exceed the listing limit.");

        const code = field("code").toLowerCase();
        if (editing === "new" && !code) return setMessage("Enter a plan code, e.g. gold.");
        setSaving(true);
        try {
            await savePlan(input, editing === "new" ? { code } : { id: (editing as Plan).id });
            setMessage("");
            setEditing(null);
            plans.reload();
        } catch (error) {
            setMessage(errorMessage(error));
        } finally {
            setSaving(false);
        }
    }

    const current = editing && editing !== "new" ? editing : null;
    const values: Record<string, string | number> = current
        ? { name: current.name, nameAr: current.nameAr, priceUsd: current.priceUsd, durationDays: current.durationDays, listingLimit: current.listingLimit, featuredLimit: current.featuredLimit }
        : { name: "", nameAr: "", priceUsd: "", durationDays: 30, listingLimit: "", featuredLimit: 0 };

    return (
        <>
            <Notice>{text("Changes apply to new purchases only. Owners keep the price and limits they bought until their plan ends.")}</Notice>
            {message && <Notice tone="error">{message}</Notice>}
            {plans.error && <Notice tone="error">{plans.error}</Notice>}
            {plans.loading && <Loading />}
            {plans.data && (
                <DataTable columns={["Plan", "Price", "Days", "Listings", "Featured", "Owners now", "Status", "Actions"]}>
                    {plans.data.map((p) => (
                        <tr key={p.id}>
                            <td className="font-semibold">{p.name} <span className="font-normal text-muted">({p.code})</span></td>
                            <td>${p.priceUsd}</td><td>{p.durationDays}</td><td>{p.listingLimit}</td><td>{p.featuredLimit}</td>
                            <td>{p.subscriberCount ?? 0}</td>
                            <td>{p.isActive ? text("Active") : text("Off")}</td>
                            <td><Button onClick={() => { setEditing(p); setMessage(""); }}>Edit</Button></td>
                        </tr>
                    ))}
                </DataTable>
            )}
            <div className="mt-4">
                {!editing && <Button variant="primary" onClick={() => { setEditing("new"); setMessage(""); }}>New plan</Button>}
            </div>
            {editing && (
                <form key={current?.id ?? "new"} className="mt-4 grid max-w-3xl gap-3 rounded border border-line p-5 sm:grid-cols-2"
                    onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
                    <h2 className="font-serif text-lg font-bold sm:col-span-2">{current ? text("Edit {{name}}", { name: current.name }) : text("New plan")}</h2>
                    {!current && <label className="text-sm font-medium">{text("Code")}<input name="code" className="field mt-1" placeholder={text("e.g. gold")} /></label>}
                    <label className="text-sm font-medium">{text("English name")}<input name="name" className="field mt-1" defaultValue={values.name} /></label>
                    <label className="text-sm font-medium">{text("Arabic name")}<input name="nameAr" dir="rtl" lang="ar" className="field mt-1" defaultValue={values.nameAr} /></label>
                    {NUMBER_FIELDS.map(([name, label, step]) => (
                        <label key={name} className="text-sm font-medium">
                            {text(label)}
                            <input name={name} type="number" min="0" step={step} className="field mt-1" defaultValue={values[name]}
                                disabled={current?.code === "free" && name === "priceUsd"} />
                        </label>
                    ))}
                    <label className="flex items-center gap-2 text-sm font-medium">
                        <input name="isActive" type="checkbox" defaultChecked={current ? current.isActive : true} disabled={current?.code === "free"} />
                        {text("Available to owners")} {current?.code === "free" && <span className="text-muted">{text("(the free plan stays on)")}</span>}
                    </label>
                    <div className="flex gap-2 sm:col-span-2">
                        <Button type="submit" variant="primary" disabled={saving}>Save</Button>
                        <Button type="button" onClick={() => { setEditing(null); setMessage(""); }}>Cancel</Button>
                    </div>
                </form>
            )}
        </>
    );
}

/** Owner: past payments, newest first. Shows Stripe's reference, never card details. */
function PaymentHistory({ refreshKey }: { refreshKey: number }) {
    const text = useText();
    const [page, setPage] = useState(1);
    const history = useRequest(() => listPayments(page), `payments-${page}-${refreshKey}`);

    return (
        <section className="mt-8" aria-label={text("Payment history")}>
            <h2 className="mb-3 font-serif text-xl font-bold">{text("Payment history")}</h2>
            {history.error && <Notice tone="error">{history.error}</Notice>}
            {history.loading && <Loading />}
            {history.data && history.data.rows.length === 0 && <p className="text-sm text-muted">{text("No payments yet.")}</p>}
            {history.data && history.data.rows.length > 0 && (
                <>
                    <DataTable columns={["Date", "Plan", "Amount", "Status", "Reference"]}>
                        {history.data.rows.map((p) => (
                            <tr key={p.id}>
                                <td>{new Date(p.paid_at ?? p.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
                                <td className="font-semibold">{p.plan_name}</td>
                                <td>{formatPayment(p.amount, p.currency)}</td>
                                <td><StatusBadge status={PAYMENT_LABEL[p.status]} /></td>
                                <td className="break-all font-mono text-xs">{p.reference}</td>
                            </tr>
                        ))}
                    </DataTable>
                    <div className="mt-3 flex items-center justify-end gap-3 text-sm">
                        <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>{text("Previous")}</Button>
                        <span>{text("Page {{page}} of {{pages}}", { page, pages: history.data.totalPages })}</span>
                        <Button disabled={page >= history.data.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
                    </div>
                </>
            )}
        </section>
    );
}

/** Admin: every payment on the platform, with who paid and for which plan. Never shows card data. */
function AllPayments() {
    const text = useText();
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState<PaymentStatus | "">("");
    const list = useRequest(() => listAllPayments(page, status), `all-payments-${page}-${status}`);

    return (
        <section aria-label={text("All payments")}>
            <label className="mb-4 block text-sm font-medium">
                {text("Status")}
                <select className="field mt-1 max-w-48" value={status} onChange={(e) => { setStatus(e.target.value as PaymentStatus | ""); setPage(1); }}>
                    <option value="">{text("All")}</option>
                    {(Object.keys(PAYMENT_LABEL) as PaymentStatus[]).map((s) => <option key={s} value={s}>{text(PAYMENT_LABEL[s])}</option>)}
                </select>
            </label>
            {list.error && <Notice tone="error">{list.error}</Notice>}
            {list.loading && !list.data && <Loading />}
            {list.data && list.data.rows.length === 0 && <p className="text-sm text-muted">{text("No payments found.")}</p>}
            {list.data && list.data.rows.length > 0 && (
                <>
                    <DataTable columns={["Date", "Owner", "Plan", "Amount", "Status", "Reference"]}>
                        {list.data.rows.map((p) => (
                            <tr key={p.id}>
                                <td>{new Date(p.paid_at ?? p.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
                                <td><span className="font-semibold">{p.owner_name}</span><br /><span className="text-xs text-muted">{p.owner_email}</span></td>
                                <td>{p.plan_name}</td>
                                <td>{formatPayment(p.amount, p.currency)}</td>
                                <td><StatusBadge status={PAYMENT_LABEL[p.status]} /></td>
                                <td className="break-all font-mono text-xs">{p.reference}</td>
                            </tr>
                        ))}
                    </DataTable>
                    <div className="mt-3 flex items-center justify-end gap-3 text-sm">
                        <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>{text("Previous")}</Button>
                        <span>{text("Page {{page}} of {{pages}}", { page, pages: list.data.totalPages })}</span>
                        <Button disabled={page >= list.data.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
                    </div>
                </>
            )}
        </section>
    );
}

/** Admin: plans and payments in two tabs. */
function AdminSubscriptions() {
    const text = useText();
    const [tab, setTab] = useState<"plans" | "payments">("plans");
    return (
        <>
            <div className="mb-5 flex gap-2" role="group" aria-label={text("Section")}>
                <Button variant={tab === "plans" ? "primary" : "outline"} aria-pressed={tab === "plans"} onClick={() => setTab("plans")}>Plans</Button>
                <Button variant={tab === "payments" ? "primary" : "outline"} aria-pressed={tab === "payments"} onClick={() => setTab("payments")}>Payments</Button>
            </div>
            {tab === "plans" ? <PlanManager /> : <AllPayments />}
        </>
    );
}

/** Owner: the plans on offer, the plan in use and how much of it is used. */
function OwnerPlans() {
    const text = useText();
    const plans = useRequest(listPlans, "plans");
    const mine = useRequest(getMySubscription, "mine");
    const [error, setError] = useState("");
    const [starting, setStarting] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [params, setParams] = useSearchParams();
    const checkout = params.get("checkout");

    // Back from Stripe. The plan changes when Stripe's webhook reaches the server, a moment after the
    // redirect, so look again a few times.
    useEffect(() => {
        if (checkout !== "success") return;
        let tries = 0;
        const timer = window.setInterval(() => {
            mine.reload();
            setRefreshKey((k) => k + 1);
            if (++tries >= 5) window.clearInterval(timer);
        }, 2000);
        return () => window.clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [checkout]);

    async function choose(planId: number) {
        setError("");
        setStarting(true);
        try {
            window.location.assign(await startCheckout(planId));
        } catch (e) {
            setError(errorMessage(e));
            setStarting(false);
        }
    }

    return (
        <>
            {checkout === "success" && (
                <Notice>
                    {text("Payment received. Your plan updates in a few seconds. This is Stripe test mode, so no real money moved.")}{" "}
                    <button type="button" className="underline" onClick={() => setParams({})}>{text("Dismiss")}</button>
                </Notice>
            )}
            {checkout === "cancelled" && (
                <Notice>
                    {text("Payment cancelled. You were not charged and your plan has not changed.")}{" "}
                    <button type="button" className="underline" onClick={() => setParams({})}>{text("Dismiss")}</button>
                </Notice>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            {mine.error && <Notice tone="error">{mine.error}</Notice>}
            {mine.data && (
                <div className="mb-5 grid gap-4 sm:grid-cols-3">
                    <StatCard icon={Layers} label="Current plan" value={mine.data.plan.name} />
                    <StatCard icon={Building2} label="Listings used" value={`${mine.data.usage.listings} / ${mine.data.limits.listings}`} />
                    <StatCard icon={Star} label="Featured used" value={`${mine.data.usage.featured} / ${mine.data.limits.featured}`} />
                </div>
            )}
            {plans.error && <Notice tone="error">{plans.error}</Notice>}
            {plans.loading && <Loading />}
            <div className="grid gap-4 md:grid-cols-3">
                {plans.data?.map((plan) => (
                    <SubscriptionCard key={plan.code} plan={plan} current={plan.code === mine.data?.plan.code || starting}
                        onChoose={() => void choose(plan.id)} />
                ))}
            </div>
            <p className="mt-3 text-xs text-muted">{text("Payments run in Stripe test mode. Use the test card 4242 4242 4242 4242 with any future date and any CVC. No real money is charged.")}</p>
            <PaymentHistory refreshKey={refreshKey} />
        </>
    );
}

export default function Subscriptions({ admin = false }: { admin?: boolean }) {
    return (
        <DashboardLayout role={admin ? "admin" : "owner"} title="Subscription Plans"
            subtitle={admin ? "Set prices and listing limits for each plan, and review all payments." : "Choose the plan that fits your real estate needs on AQARIVO."}>
            {admin ? <AdminSubscriptions /> : <OwnerPlans />}
        </DashboardLayout>
    );
}
