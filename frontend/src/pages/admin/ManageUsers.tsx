import { useState } from "react";

import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { DataTable, Notice, StatusBadge } from "../../components/layout/DashboardLayout";
import { formatDate, listUsers, setUserStatus, type AdminUser } from "../../services/admin-service";
import { errorMessage } from "../../services/api";
import { useRequest } from "../../hooks/useRequest";

export default function ManageUsers() {
    const [filters, setFilters] = useState({ q: "", role: "", status: "" });
    const [page, setPage] = useState(1);
    const [actionError, setActionError] = useState("");

    const { data, loading, error, reload } = useRequest(
        () => listUsers({ page, limit: 10, q: filters.q.trim() || undefined, role: filters.role || undefined, status: filters.status || undefined }),
        JSON.stringify({ ...filters, page }),
    );
    const pages = Math.max(1, Math.ceil((data?.meta?.total ?? 0) / 10));

    function change(patch: Partial<typeof filters>) {
        setFilters({ ...filters, ...patch });
        setPage(1);
    }

    async function toggle(user: AdminUser) {
        const next = user.status === "active" ? "suspended" : "active";
        if (next === "suspended" && !window.confirm(`Suspend ${user.full_name}? They will be blocked immediately.`)) return;
        setActionError("");
        try {
            await setUserStatus(user.id, next);
            reload();
        } catch (e) {
            setActionError(errorMessage(e));
        }
    }

    return (
        <DashboardLayout role="admin" title="Users" subtitle="Search accounts and activate or suspend them.">
            <div className="mb-4 flex flex-wrap gap-2">
                <input aria-label="Search by name or email" placeholder="Search by name or email" className="field max-w-xs" maxLength={100}
                    value={filters.q} onChange={(e) => change({ q: e.target.value })} />
                <select aria-label="Role" className="field max-w-40" value={filters.role} onChange={(e) => change({ role: e.target.value })}>
                    <option value="">All roles</option><option value="customer">Customer</option><option value="owner">Owner</option><option value="admin">Admin</option>
                </select>
                <select aria-label="Status" className="field max-w-40" value={filters.status} onChange={(e) => change({ status: e.target.value })}>
                    <option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option>
                </select>
            </div>
            {(error || actionError) && <Notice tone="error">{error || actionError}</Notice>}
            {loading && !data && <Loading />}
            {data && data.data.length === 0 && <EmptyState title="No users found">Try a different search or filter.</EmptyState>}
            {data && data.data.length > 0 && (
                <>
                    <DataTable columns={["Name", "Email", "Role", "Joined", "Status", "Actions"]}>
                        {data.data.map((user) => (
                            <tr key={user.id}>
                                <td className="font-semibold">{user.full_name}</td>
                                <td>{user.email}</td>
                                <td className="capitalize">{user.role}</td>
                                <td>{formatDate(user.created_at)}</td>
                                <td><StatusBadge status={user.status} /></td>
                                <td>
                                    {user.role === "admin" ? (
                                        <span className="text-xs text-muted" title="Admin accounts cannot be suspended">Protected</span>
                                    ) : (
                                        <Button variant={user.status === "active" ? "danger" : "outline"} onClick={() => toggle(user)}>
                                            {user.status === "active" ? "Suspend" : "Activate"}
                                        </Button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </DataTable>
                    <div className="mt-3 flex items-center justify-end gap-3 text-sm">
                        <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                        <span>Page {page} of {pages}</span>
                        <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
                    </div>
                </>
            )}
        </DashboardLayout>
    );
}
