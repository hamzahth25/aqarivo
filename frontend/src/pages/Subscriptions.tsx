import { Building2, Layers, Star } from "lucide-react";
import { useState } from "react";

import SubscriptionCard from "../components/business/SubscriptionCard";
import Button from "../components/common/Button";
import Loading from "../components/common/Loading";
import DashboardLayout, { DataTable, Notice, StatCard } from "../components/layout/DashboardLayout";
import { errorMessage } from "../services/api";
import { useRequest } from "../hooks/useRequest";
import {
    getMySubscription, listAllPlans, listPlans, savePlan, type Plan, type PlanInput,
} from "../services/subscriptionPlans-service";

const NUMBER_FIELDS = [
    ["priceUsd", "Price (USD)", "0.01"], ["durationDays", "Duration (days)", "1"],
    ["listingLimit", "Listing limit", "1"], ["featuredLimit", "Featured limit", "1"],
] as const;

/** Admin: create and edit plans. Plans are switched off, never deleted, because subscriptions refer to them. */
function PlanManager() {
    const plans = useRequest(listAllPlans, "all-plans");
    const [editing, setEditing] = useState<Plan | "new" | null>(null);
    const [message, setMessage] = useState("");
    const [saving, setSaving] = useState(false);

    async function submit(form: HTMLFormElement) {
        const data = new FormData(form);
        const text = (name: string) => String(data.get(name) ?? "").trim();
        const input: PlanInput = {
            name: text("name"), nameAr: text("nameAr"), priceUsd: Number(text("priceUsd")),
            durationDays: Number(text("durationDays")), listingLimit: Number(text("listingLimit")),
            featuredLimit: Number(text("featuredLimit")), isActive: data.get("isActive") === "on",
        };
        if (!input.name || !input.nameAr) return setMessage("Enter the plan name in English and Arabic.");
        if (text("priceUsd") === "" || !(input.priceUsd >= 0)) return setMessage("Price must be 0 or more.");
        if (!Number.isInteger(input.durationDays) || input.durationDays < 1) return setMessage("Duration must be at least 1 day.");
        if (!Number.isInteger(input.listingLimit) || input.listingLimit < 1) return setMessage("Listing limit must be at least 1.");
        if (!Number.isInteger(input.featuredLimit) || input.featuredLimit < 0) return setMessage("Featured limit cannot be negative.");
        if (input.featuredLimit > input.listingLimit) return setMessage("Featured placements cannot exceed the listing limit.");

        const code = text("code").toLowerCase();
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
            <Notice>Changes apply to new purchases only. Owners keep the price and limits they bought until their plan ends.</Notice>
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
                            <td>{p.isActive ? "Active" : "Off"}</td>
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
                    <h2 className="font-serif text-lg font-bold sm:col-span-2">{current ? `Edit ${current.name}` : "New plan"}</h2>
                    {!current && <label className="text-sm font-medium">Code<input name="code" className="field mt-1" placeholder="e.g. gold" /></label>}
                    <label className="text-sm font-medium">English name<input name="name" className="field mt-1" defaultValue={values.name} /></label>
                    <label className="text-sm font-medium">Arabic name<input name="nameAr" dir="rtl" lang="ar" className="field mt-1" defaultValue={values.nameAr} /></label>
                    {NUMBER_FIELDS.map(([name, label, step]) => (
                        <label key={name} className="text-sm font-medium">
                            {label}
                            <input name={name} type="number" min="0" step={step} className="field mt-1" defaultValue={values[name]}
                                disabled={current?.code === "free" && name === "priceUsd"} />
                        </label>
                    ))}
                    <label className="flex items-center gap-2 text-sm font-medium">
                        <input name="isActive" type="checkbox" defaultChecked={current ? current.isActive : true} disabled={current?.code === "free"} />
                        Available to owners {current?.code === "free" && <span className="text-muted">(the free plan stays on)</span>}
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

/** Owner: the plans on offer, the plan in use and how much of it is used. */
function OwnerPlans() {
    const plans = useRequest(listPlans, "plans");
    const mine = useRequest(getMySubscription, "mine");
    const [message, setMessage] = useState("");

    return (
        <>
            {message && <Notice>{message}</Notice>}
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
                    <SubscriptionCard key={plan.code} plan={plan} current={plan.code === mine.data?.plan.code}
                        onChoose={() => setMessage(`Test checkout for ${plan.name} is not connected yet.`)} />
                ))}
            </div>
        </>
    );
}

export default function Subscriptions({ admin = false }: { admin?: boolean }) {
    return (
        <DashboardLayout role={admin ? "admin" : "owner"} title="Subscription Plans"
            subtitle={admin ? "Set prices and listing limits for each plan." : "Choose the plan that fits your real estate needs on AQARIVO."}>
            {admin ? <PlanManager /> : <OwnerPlans />}
        </DashboardLayout>
    );
}
