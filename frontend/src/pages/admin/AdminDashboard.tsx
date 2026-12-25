import { Building2, Clock, CreditCard, Eye, Flag, Layers, Star, Users } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { Notice, StatCard } from "../../components/layout/DashboardLayout";
import { useRequest } from "../../hooks/useRequest";
import { listProperties } from "../../services/admin-service";
import { getPlatformStats, lastDays } from "../../services/analytics-service";
import { ListingTable, ReviewDialog } from "./ManageProperties";

const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

async function loadOverview() {
    const { from, to } = lastDays(30);
    const [stats, pending] = await Promise.all([getPlatformStats(from, to), listProperties({ status: "pending", limit: 4 })]);
    return { stats, recent: pending.data };
}

/** Admin home: platform totals from one statistics request, with links to each management page. */
export default function AdminDashboard() {
    const [selected, setSelected] = useState<number | null>(null);
    const { data, loading, error, reload } = useRequest(loadOverview, "overview");
    const s = data?.stats;

    return (
        <DashboardLayout role="admin" title="Admin Dashboard" subtitle="Manage users, properties, reviews, and subscriptions on AQARIVO.">
            {error && <Notice tone="error">{error}</Notice>}
            {loading && !data && <Loading />}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Link to="/admin/users" aria-label="Manage users"><StatCard icon={Users} value={s?.users.total ?? "—"} label={`Users (${s?.users.suspended ?? 0} suspended)`} /></Link>
                <Link to="/admin/properties" aria-label="Manage properties"><StatCard icon={Building2} value={s?.listings.total ?? "—"} label="Total Properties" /></Link>
                <Link to="/admin/properties" aria-label="Pending reviews"><StatCard icon={Clock} value={s?.listings.by_status.pending ?? "—"} label="Pending Reviews" /></Link>
                <Link to="/admin/reports" aria-label="Open reports"><StatCard icon={Flag} value={s?.reports.open ?? "—"} label="Open Reports" /></Link>
                <Link to="/admin/subscriptions" aria-label="Subscriptions"><StatCard icon={Layers} value={s?.subscriptions.active ?? "—"} label="Active Subscriptions" /></Link>
                <Link to="/admin/subscriptions" aria-label="Payments"><StatCard icon={CreditCard} value={s ? usd(s.payments.revenue_in_period) : "—"} label="Revenue, last 30 days" /></Link>
                <Link to="/admin/analytics" aria-label="Statistics"><StatCard icon={Eye} value={s?.views.in_period ?? "—"} label="Views, last 30 days" /></Link>
                <Link to="/admin/properties" aria-label="Featured listings"><StatCard icon={Star} value={s?.listings.featured_now ?? "—"} label="Featured Now" /></Link>
            </div>

            <div className="mb-3 mt-7 flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold">Recent Listing Reviews</h2>
                <Link to="/admin/properties" className="text-sm font-semibold">View All Reviews ›</Link>
            </div>
            {data && data.recent.length === 0 && <EmptyState title="No listings waiting for review" />}
            {data && data.recent.length > 0 && <ListingTable listings={data.recent} onView={setSelected} />}
            {selected !== null && <ReviewDialog id={selected} onClose={() => setSelected(null)} onChanged={reload} />}
        </DashboardLayout>
    );
}
