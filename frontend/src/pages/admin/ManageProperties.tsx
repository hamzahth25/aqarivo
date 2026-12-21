import { Building2, Eye, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { DataTable, Notice, StatusBadge } from "../../components/layout/DashboardLayout";
import {
    formatDate, formatMoney, getProperty, listProperties, moderateProperty,
    type AdminProperty, type ModerationAction, type PropertyStatus,
} from "../../services/admin-service";
import { errorMessage, useRequest } from "../../services/api";

export function ListingTable({ listings, onView }: { listings: AdminProperty[]; onView: (id: number) => void }) {
    return (
        <DataTable columns={["Listing", "Location", "Type", "Price", "Submitted", "Status", "Actions"]}>
            {listings.map((p) => (
                <tr key={p.id}>
                    <td>
                        <span className="flex items-center gap-3 font-semibold">
                            <span className="grid h-10 w-16 shrink-0 place-items-center rounded bg-sand text-gold">
                                <Building2 size={18} aria-hidden="true" />
                            </span>
                            {p.title}
                        </span>
                    </td>
                    <td>{p.city_en}, {p.country_en}</td>
                    <td className="capitalize">{p.property_type}</td>
                    <td className="font-semibold">{formatMoney(p.price, p.currency)}</td>
                    <td>{formatDate(p.created_at)}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td>
                        <Button onClick={() => onView(p.id)} aria-label={`Review ${p.title}`}>
                            <Eye size={14} aria-hidden="true" /> View
                        </Button>
                    </td>
                </tr>
            ))}
        </DataTable>
    );
}

export function ReviewDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [note, setNote] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const { data: p, loading, error: loadError } = useRequest(() => getProperty(id), `property-${id}`);

    useEffect(() => {
        if (!dialog.current?.open) dialog.current?.showModal();
    }, []);

    async function act(action: ModerationAction) {
        if ((action === "reject" || action === "archive") && !note.trim()) {
            setError(`Write a note explaining why you ${action} this listing.`);
            return;
        }
        setBusy(true);
        setError("");
        try {
            await moderateProperty(id, action, note.trim());
            onChanged();
            onClose();
        } catch (e) {
            setError(errorMessage(e));
            setBusy(false);
        }
    }

    return (
        <dialog ref={dialog} onClose={onClose} className="m-auto w-[min(94vw,40rem)] rounded border border-line bg-ivory p-6 backdrop:bg-black/40">
            <div className="mb-3 flex items-start justify-between gap-3">
                <h2 className="font-serif text-2xl font-bold">{p?.title ?? "Review listing"}</h2>
                <button type="button" onClick={onClose} aria-label="Close"><X /></button>
            </div>
            {loadError && <Notice tone="error">{loadError}</Notice>}
            {loading && <Loading />}
            {p && (
                <>
                    {p.images.length > 0 && (
                        <div className="mb-3 flex gap-2 overflow-x-auto">
                            {p.images.map((image) => <img key={image.id} src={image.image_url} alt="" className="h-28 rounded object-cover" />)}
                        </div>
                    )}
                    <p className="text-sm text-muted">{p.address} · {p.city_en}, {p.country_en} · {Number(p.area_sqm)} m²</p>
                    <p className="mt-1 font-serif text-xl font-bold">{formatMoney(p.price, p.currency)}</p>
                    <p className="mt-2 text-sm">{p.description}</p>
                    <p className="mt-2 text-sm text-muted">Owner: {p.owner_name} ({p.owner_email})</p>
                    <p className="mt-3 flex items-center gap-2">
                        <StatusBadge status={p.status} />
                        {p.verified_at && <StatusBadge status="verified" />}
                    </p>
                    <label className="mt-4 block text-sm font-medium">
                        Review note (required to reject or archive)
                        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} className="field mt-1" />
                    </label>
                    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                        {p.status !== "archived" && <Button variant="danger" disabled={busy} onClick={() => act("archive")}>Archive</Button>}
                        {p.status === "pending" && <Button variant="danger" disabled={busy} onClick={() => act("reject")}>Reject</Button>}
                        {p.status === "pending" && <Button variant="primary" disabled={busy} onClick={() => act("approve")}>Approve</Button>}
                        {p.status === "approved" && (
                            <Button variant="primary" disabled={busy} onClick={() => act(p.verified_at ? "unverify" : "verify")}>
                                {p.verified_at ? "Remove verification" : "Verify"}
                            </Button>
                        )}
                    </div>
                </>
            )}
        </dialog>
    );
}

const STATUSES: PropertyStatus[] = ["pending", "approved", "rejected", "archived"];

function Moderation() {
    const [status, setStatus] = useState<PropertyStatus>("pending");
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<number | null>(null);
    const { data, loading, error, reload } = useRequest(() => listProperties({ status, page, limit: 10 }), `${status}-${page}`);
    const pages = Math.max(1, Math.ceil((data?.meta?.total ?? 0) / 10));

    return (
        <>
            <div className="mb-4 flex flex-wrap gap-2">
                {STATUSES.map((s) => (
                    <Button key={s} variant={s === status ? "primary" : "outline"} className="capitalize" onClick={() => { setStatus(s); setPage(1); }}>{s}</Button>
                ))}
            </div>
            {error && <Notice tone="error">{error}</Notice>}
            {loading && <Loading />}
            {!loading && data && data.data.length === 0 && <EmptyState title={`No ${status} listings`} />}
            {!loading && data && data.data.length > 0 && (
                <>
                    <ListingTable listings={data.data} onView={setSelected} />
                    <div className="mt-3 flex items-center justify-end gap-3 text-sm">
                        <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                        <span>Page {page} of {pages}</span>
                        <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
                    </div>
                </>
            )}
            {selected !== null && <ReviewDialog id={selected} onClose={() => setSelected(null)} onChanged={reload} />}
        </>
    );
}

/** AQR-56 screen design. Sample rows until the metadata API exists. */
const REFERENCE = {
    Countries: { extra: "Code / currency", rows: [["Lebanon", "لبنان", "LB · LBP"], ["United Arab Emirates", "الإمارات العربية المتحدة", "AE · AED"]] },
    Cities: { extra: "Country", rows: [["Beirut", "بيروت", "Lebanon"], ["Dubai", "دبي", "United Arab Emirates"]] },
    "Property types": { extra: "Slug", rows: [["Apartment", "شقة", "apartment"], ["Villa", "فيلا", "villa"]] },
    Amenities: { extra: "Slug", rows: [["Parking", "موقف سيارات", "parking"], ["Swimming pool", "مسبح", "pool"]] },
};
type ReferenceKind = keyof typeof REFERENCE;

function ReferenceData() {
    const [kind, setKind] = useState<ReferenceKind>("Countries");
    const [tables, setTables] = useState(() => structuredClone(REFERENCE));
    const [error, setError] = useState("");
    const { extra, rows } = tables[kind];

    function add(form: HTMLFormElement) {
        const data = new FormData(form);
        const values = ["en", "ar", "extra"].map((name) => String(data.get(name)).trim());
        if (values.some((v) => !v)) return setError("Fill in every field, in both languages.");
        if (rows.some((row) => row[0].toLowerCase() === values[0].toLowerCase())) return setError(`"${values[0]}" already exists.`);
        setTables({ ...tables, [kind]: { extra, rows: [...rows, values] } });
        setError("");
        form.reset();
    }

    return (
        <>
            <Notice>Sample data: changes are not saved until the metadata API is built (AQR-56).</Notice>
            <div className="mb-4 flex flex-wrap gap-2">
                {(Object.keys(REFERENCE) as ReferenceKind[]).map((k) => (
                    <Button key={k} variant={k === kind ? "primary" : "outline"} onClick={() => { setKind(k); setError(""); }}>{k}</Button>
                ))}
            </div>
            <form key={kind} className="mb-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); add(e.currentTarget); }}>
                <label className="text-sm font-medium">English name<input name="en" className="field mt-1" /></label>
                <label className="text-sm font-medium">Arabic name<input name="ar" dir="rtl" lang="ar" className="field mt-1" /></label>
                <label className="text-sm font-medium">{extra}<input name="extra" className="field mt-1" /></label>
                <Button type="submit" variant="primary" className="py-2">Add</Button>
            </form>
            {error && <Notice tone="error">{error}</Notice>}
            <DataTable columns={["English name", "Arabic name", extra]}>
                {rows.map(([en, ar, more]) => (
                    <tr key={en}><td className="font-semibold">{en}</td><td dir="rtl" lang="ar">{ar}</td><td>{more}</td></tr>
                ))}
            </DataTable>
        </>
    );
}

export default function ManageProperties() {
    const [tab, setTab] = useState<"listings" | "reference">("listings");

    return (
        <DashboardLayout role="admin" title="Properties" subtitle="Review listings and manage the reference data they use.">
            <div role="tablist" className="mb-5 flex gap-6 border-b border-line text-sm font-semibold">
                {([["listings", "Listing reviews"], ["reference", "Reference data"]] as const).map(([value, label]) => (
                    <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
                        className={`border-b-2 pb-2 ${tab === value ? "border-gold" : "border-transparent text-muted"}`}>
                        {label}
                    </button>
                ))}
            </div>
            {tab === "listings" ? <Moderation /> : <ReferenceData />}
        </DashboardLayout>
    );
}
