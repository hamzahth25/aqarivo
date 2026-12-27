import { CreditCard, Eye, Flag, Layers, UserPlus, Users } from "lucide-react";
import { useState } from "react";

import { useText } from "../../api";
import AnalyticsChart from "../../components/business/AnalyticsChart";
import Button from "../../components/common/Button";
import Loading from "../../components/common/Loading";
import DashboardLayout, { DataTable, Notice, StatCard } from "../../components/layout/DashboardLayout";
import { useRequest } from "../../hooks/useRequest";
import { getPlatformStats, lastDays } from "../../services/analytics-service";

const PRESETS = [7, 30, 90] as const;
const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);

/** Admin: platform statistics for a chosen UTC date range. */
export default function PlatformAnalytics() {
    const text = useText();
    const [range, setRange] = useState(() => lastDays(30));
    const [draft, setDraft] = useState(range);
    const [preset, setPreset] = useState<number | null>(30);
    const stats = useRequest(() => getPlatformStats(range.from, range.to), `${range.from}_${range.to}`);
    const data = stats.data;
    const invalid = !draft.from || !draft.to || draft.from > draft.to;

    return (
        <DashboardLayout role="admin" title="Platform Statistics" subtitle="Users, listings, reports, subscriptions and payments over time.">
            <Notice>
                {text("Dates are UTC days. Views count page views, not people, so they are not unique visitors. Totals marked “now” ignore the date range.")}
            </Notice>
            {stats.error && <Notice tone="error">{stats.error}</Notice>}

            <div className="mb-5 flex flex-wrap items-end gap-4">
                <div className="flex gap-2" role="group" aria-label={text("Period")}>
                    {PRESETS.map((p) => (
                        <Button key={p} variant={p === preset ? "primary" : "outline"} aria-pressed={p === preset}
                            onClick={() => { const r = lastDays(p); setRange(r); setDraft(r); setPreset(p); }}>{text("Last {{days}} days", { days: p })}</Button>
                    ))}
                </div>
                <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (!invalid) { setRange(draft); setPreset(null); } }}>
                    <label className="block text-sm font-medium">{text("From")}
                        <input type="date" className="field mt-1" value={draft.from} max={draft.to || undefined} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
                    </label>
                    <label className="block text-sm font-medium">{text("To")}
                        <input type="date" className="field mt-1" value={draft.to} min={draft.from || undefined} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
                    </label>
                    <Button type="submit" disabled={invalid}>Apply</Button>
                </form>
            </div>
            {invalid && <p role="alert" className="mb-4 text-sm text-red-800">{text("Choose a start date that is not after the end date.")}</p>}

            {stats.loading && !data && <Loading />}
            {data && (
                <>
                    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        <StatCard icon={UserPlus} label={text("New users, {{days}} days", { days: data.period.days })} value={data.users.new_in_period} />
                        <StatCard icon={Eye} label={text("Views, {{days}} days", { days: data.period.days })} value={data.views.in_period} />
                        <StatCard icon={CreditCard} label={text("Revenue, {{days}} days", { days: data.period.days })} value={usd(data.payments.revenue_in_period)} />
                        <StatCard icon={Layers} label={text("Listings created, {{days}} days", { days: data.period.days })} value={data.listings.new_in_period} />
                        <StatCard icon={Flag} label={text("Reports filed, {{days}} days", { days: data.period.days })} value={data.reports.new_in_period} />
                        <StatCard icon={Users} label="Subscriptions started in period" value={data.subscriptions.started_in_period} />
                    </div>

                    <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
                        <AnalyticsChart title="New users per day" unit="users" data={data.daily.map((d) => ({ date: d.date, value: d.new_users }))} />
                        <AnalyticsChart title="New listings per day" unit="listings" data={data.daily.map((d) => ({ date: d.date, value: d.new_listings }))} />
                        <AnalyticsChart title="Views per day" unit="views" data={data.daily.map((d) => ({ date: d.date, value: d.views }))} />
                        <AnalyticsChart title="Revenue per day (USD)" unit="USD" data={data.daily.map((d) => ({ date: d.date, value: d.revenue }))} />
                    </div>

                    <div className="mt-8 grid gap-6 lg:grid-cols-3 [&>*]:min-w-0">
                        <section aria-label="Listings by status">
                            <h2 className="mb-3 font-serif text-xl font-bold">{text("Listings now")}</h2>
                            <DataTable compact columns={["Status", "Count"]}>
                                {Object.entries(data.listings.by_status).map(([status, n]) => <tr key={status}><td className="capitalize">{text(status)}</td><td>{n.toLocaleString("en-US")}</td></tr>)}
                                <tr><td className="font-semibold">{text("Total")}</td><td className="font-semibold">{data.listings.total.toLocaleString("en-US")}</td></tr>
                            </DataTable>
                        </section>
                        <section aria-label="Reports by status">
                            <h2 className="mb-3 font-serif text-xl font-bold">{text("Reports now")}</h2>
                            <DataTable compact columns={["Status", "Count"]}>
                                {Object.entries(data.reports.by_status).map(([status, n]) => <tr key={status}><td className="capitalize">{text(status)}</td><td>{n.toLocaleString("en-US")}</td></tr>)}
                                <tr><td className="font-semibold">{text("Total")}</td><td className="font-semibold">{data.reports.total.toLocaleString("en-US")}</td></tr>
                            </DataTable>
                        </section>
                        <section aria-label="Subscribers by plan">
                            <h2 className="mb-3 font-serif text-xl font-bold">{text("Active subscribers now")}</h2>
                            <DataTable compact columns={["Plan", "Subscribers"]}>
                                {data.subscriptions.by_plan.map((p) => <tr key={p.code}><td>{p.name}{!p.is_active && ` ${text("(off)")}`}</td><td>{p.active.toLocaleString("en-US")}</td></tr>)}
                            </DataTable>
                        </section>
                    </div>
                    <p className="mt-4 text-sm text-muted">
                        {text("All-time revenue {{revenue}} · {{pending}} pending · {{failed}} failed in period · {{refunded}} refunded.", {
                            revenue: usd(data.payments.revenue_all_time), pending: data.payments.pending,
                            failed: data.payments.failed_in_period, refunded: data.payments.refunded,
                        })}
                    </p>
                </>
            )}
        </DashboardLayout>
    );
}
