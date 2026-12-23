import { Building2, CircleCheck, Clock, Users } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { Notice, StatCard } from "../../components/layout/DashboardLayout";
import { listProperties, listUsers, type PropertyStatus } from "../../services/admin-service";
import { useRequest } from "../../hooks/useRequest";
import { ListingTable, ReviewDialog } from "./ManageProperties";

const ALL: PropertyStatus[] = ["draft", "pending", "approved", "rejected", "archived"];

async function loadOverview() {
    const [users, ...byStatus] = await Promise.all([
        listUsers({ limit: 1 }),
        ...ALL.map((status) => listProperties({ status, limit: 4 })),
    ]);
    const [, pending, approved] = byStatus;

    return {
        users: users.meta?.total ?? 0,
        properties: byStatus.reduce((sum, r) => sum + (r.meta?.total ?? 0), 0),
        pending: pending.meta?.total ?? 0,
        approved: approved.meta?.total ?? 0,
        recent: [...pending.data, ...approved.data].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4),
    };
}

export default function AdminDashboard() {
    const [selected, setSelected] = useState<number | null>(null);
    const { data, loading, error, reload } = useRequest(loadOverview, "overview");

    return (
        <DashboardLayout role="admin" title="Admin Dashboard" subtitle="Manage users, properties, reviews, and subscriptions on AQARIVO.">
            {error && <Notice tone="error">{error}</Notice>}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard icon={Users} value={data?.users ?? "—"} label="Total Users" />
                <StatCard icon={Building2} value={data?.properties ?? "—"} label="Total Properties" />
                <StatCard icon={Clock} value={data?.pending ?? "—"} label="Pending Reviews" />
                <StatCard icon={CircleCheck} value={data?.approved ?? "—"} label="Approved Properties" />
            </div>

            <div className="mb-3 mt-7 flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold">Recent Listing Reviews</h2>
                <Link to="/admin/properties" className="text-sm font-semibold">View All Reviews ›</Link>
            </div>
            {loading && <Loading />}
            {data && data.recent.length === 0 && <EmptyState title="No listings to review yet" />}
            {data && data.recent.length > 0 && <ListingTable listings={data.recent} onView={setSelected} />}
            {selected !== null && <ReviewDialog id={selected} onClose={() => setSelected(null)} onChanged={reload} />}
        </DashboardLayout>
    );
}
