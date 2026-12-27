import { useState } from "react";

import { useText } from "../../api";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { DataTable, Notice, StatusBadge } from "../../components/layout/DashboardLayout";
import { formatDate } from "../../services/admin-service";
import { errorMessage } from "../../services/api";
import { useRequest } from "../../hooks/useRequest";
import { listReports, updateReport, type Report, type ReportStatus } from "../../services/reports.service";
import { ReviewDialog } from "./ManageProperties";

export default function Reports() {
    const text = useText();
    const [filter, setFilter] = useState<ReportStatus | "all">("all");
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<Report | null>(null);
    const [listingId, setListingId] = useState<number | null>(null);
    const [note, setNote] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const { data, loading, error: loadError, reload } = useRequest(
        () => listReports({ status: filter === "all" ? undefined : filter, page, limit: 10 }),
        `${filter}-${page}`,
    );
    const pages = Math.max(1, Math.ceil((data?.meta?.total ?? 0) / 10));
    const isOpen = selected?.status === "pending" || selected?.status === "reviewing";

    function open(report: Report) {
        setSelected(report);
        setNote(report.resolution_note ?? "");
        setError("");
    }

    async function decide(status: "reviewing" | "resolved" | "dismissed") {
        if (status !== "reviewing" && !note.trim()) return setError(text("Write a note about your decision."));
        setBusy(true);
        setError("");
        try {
            await updateReport(selected!.id, status, note.trim());
            setSelected(null);
            reload();
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }

    return (
        <DashboardLayout role="admin" title="Reports" subtitle="Investigate reported listings and resolve or dismiss them.">
            <div className="mb-4 flex flex-wrap gap-2">
                {(["all", "pending", "reviewing", "resolved", "dismissed"] as const).map((s) => (
                    <Button key={s} variant={s === filter ? "primary" : "outline"} className="capitalize"
                        onClick={() => { setFilter(s); setPage(1); setSelected(null); }}>{s}</Button>
                ))}
            </div>
            {loadError && <Notice tone="error">{loadError}</Notice>}
            {loading && <Loading />}
            {!loading && data && data.data.length === 0 && <EmptyState title="No reports here" />}
            {!loading && data && data.data.length > 0 && (
                <>
                    <DataTable columns={["Listing", "Reason", "Reported by", "Date", "Status", "Actions"]}>
                        {data.data.map((r) => (
                            <tr key={r.id}>
                                <td className="font-semibold">{r.property_title}</td>
                                <td>{text(r.reason)}</td>
                                <td>{r.reporter_name}</td>
                                <td>{formatDate(r.created_at)}</td>
                                <td><StatusBadge status={r.status} /></td>
                                <td><Button onClick={() => open(r)}>View</Button></td>
                            </tr>
                        ))}
                    </DataTable>
                    <div className="mt-3 flex items-center justify-end gap-3 text-sm">
                        <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>{text("Previous")}</Button>
                        <span>{text("Page {{page}} of {{pages}}", { page, pages })}</span>
                        <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
                    </div>
                </>
            )}
            {selected && (
                <section className="mt-5 rounded border border-line p-5" aria-label={text("Report details")}>
                    <h2 className="font-serif text-xl font-bold">{selected.property_title}</h2>
                    <p className="text-sm text-muted">{text(selected.reason)}{selected.details && ` — ${selected.details}`}</p>
                    <p className="text-sm text-muted">{text("Reported by")}: {selected.reporter_name} ({selected.reporter_email})</p>
                    <Button className="mt-2" onClick={() => setListingId(selected.property_id)}>Open listing</Button>
                    <label className="mt-3 block text-sm font-medium">
                        {text("Decision note")}
                        <textarea className="field mt-1" rows={2} maxLength={1000} readOnly={!isOpen} value={note} onChange={(e) => setNote(e.target.value)} />
                    </label>
                    {error && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
                    <div className="mt-3 flex flex-wrap justify-end gap-2">
                        <Button onClick={() => setSelected(null)}>Close</Button>
                        {selected.status === "pending" && <Button disabled={busy} onClick={() => decide("reviewing")}>Start reviewing</Button>}
                        {isOpen && (
                            <>
                                <Button variant="danger" disabled={busy} onClick={() => decide("dismissed")}>Dismiss</Button>
                                <Button variant="primary" disabled={busy} onClick={() => decide("resolved")}>Resolve</Button>
                            </>
                        )}
                    </div>
                </section>
            )}
            {listingId !== null && <ReviewDialog id={listingId} onClose={() => setListingId(null)} onChanged={reload} />}
        </DashboardLayout>
    );
}
