import { BarChart3, Building2, Eye } from "lucide-react";
import { useState } from "react";

import { useText } from "../api";
import AnalyticsChart from "../components/business/AnalyticsChart";
import Button from "../components/common/Button";
import EmptyState from "../components/common/EmptyState";
import Loading from "../components/common/Loading";
import DashboardLayout, { DataTable, Notice, StatCard, StatusBadge } from "../components/layout/DashboardLayout";
import { useRequest } from "../hooks/useRequest";
import { PERIODS, getOwnerAnalytics, type Period } from "../services/analytics-service";

const lastViewed = (value: string | null) =>
    value ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Never";

/** Owner: how often their listings were viewed. Counts page views, not people. */
export default function OwnerAnalytics() {
    const text = useText();
    const [days, setDays] = useState<Period>(30);
    const [propertyId, setPropertyId] = useState<number | null>(null);

    // The unfiltered numbers feed the cards, the table and the listing picker; the second request only
    // narrows the chart to one listing.
    const all = useRequest(() => getOwnerAnalytics(days), `all-${days}`);
    const one = useRequest(() => (propertyId ? getOwnerAnalytics(days, propertyId) : Promise.resolve(null)), `one-${days}-${propertyId}`);

    const data = all.data;
    const shown = propertyId && one.data ? one.data : data;
    const hasDemo = data?.listings.some((l) => l.title.startsWith("[Demo]"));

    return (
        <DashboardLayout role="owner" title="Listing Analytics" subtitle="See how often your listings are viewed.">
            <Notice>
                {text("These numbers count page views, not people. One person opening a listing three times is three views, so they are not unique visitors.")}
            </Notice>
            {hasDemo && <Notice>{text("Some listings here are demo data (their titles start with [Demo]).")}</Notice>}
            {(all.error || one.error) && <Notice tone="error">{all.error ?? one.error}</Notice>}

            <div className="mb-4 flex flex-wrap items-end gap-4">
                <div className="flex gap-2" role="group" aria-label={text("Period")}>
                    {PERIODS.map((p) => (
                        <Button key={p} variant={p === days ? "primary" : "outline"} aria-pressed={p === days} onClick={() => setDays(p)}>{text("Last {{days}} days", { days: p })}</Button>
                    ))}
                </div>
                {data && data.listings.length > 0 && (
                    <label className="block text-sm font-medium">
                        {text("Listing")}
                        <select className="field mt-1 max-w-64" value={propertyId ?? ""} onChange={(e) => setPropertyId(e.target.value ? Number(e.target.value) : null)}>
                            <option value="">{text("All listings")}</option>
                            {data.listings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                        </select>
                    </label>
                )}
            </div>

            {all.loading && !data && <Loading />}

            {data && shown && (
                <>
                    <div className="mb-5 grid gap-4 sm:grid-cols-3">
                        <StatCard icon={Eye} label={`${text("Views, last {{days}} days", { days })}${shown.property ? ` (${shown.property.title})` : ""}`} value={shown.totals.views_period} />
                        <StatCard icon={BarChart3} label={`${text("Views, all time")}${shown.property ? ` (${shown.property.title})` : ""}`} value={shown.totals.views_all_time} />
                        <StatCard icon={Building2} label="Listings tracked" value={data.totals.listings} />
                    </div>

                    {data.listings.length === 0 ? (
                        <EmptyState title="No listings to show yet">{text("Views appear here once your approved listings are opened by visitors.")}</EmptyState>
                    ) : (
                        <>
                            <AnalyticsChart title={`${text("Views per day")}${shown.property ? `: ${shown.property.title}` : ""}`} unit="views"
                                data={shown.daily.map((d) => ({ date: d.date, value: d.views }))} />
                            {shown.totals.views_period === 0 && <p className="mt-2 text-sm text-muted">{text("No views in this period yet.")}</p>}

                            <h2 className="mb-3 mt-8 font-serif text-xl font-bold">{text("Views by listing")}</h2>
                            <DataTable columns={["Listing", "Status", "Views in period", "Views (all time)", "Last viewed"]}>
                                {data.listings.map((l) => (
                                    <tr key={l.id}>
                                        <td className="font-semibold">{l.title}</td>
                                        <td><StatusBadge status={l.status} /></td>
                                        <td>{l.views_period.toLocaleString("en-US")}</td>
                                        <td>{l.views_total.toLocaleString("en-US")}</td>
                                        <td>{text(lastViewed(l.last_viewed_at))}</td>
                                    </tr>
                                ))}
                            </DataTable>
                        </>
                    )}
                </>
            )}
        </DashboardLayout>
    );
}
