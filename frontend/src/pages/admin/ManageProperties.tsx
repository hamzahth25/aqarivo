import { Building2, Eye, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useText } from "../../api";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { DataTable, Notice, StatusBadge } from "../../components/layout/DashboardLayout";
import {
    deleteReference, formatDate, formatMoney, getProperty, listProperties, listReference, moderateProperty, saveReference,
    type AdminProperty, type ModerationAction, type PropertyStatus, type ReferenceKind, type ReferenceRow,
} from "../../services/admin-service";
import { errorMessage } from "../../services/api";
import { useRequest } from "../../hooks/useRequest";

export function ListingTable({ listings, onView }: { listings: AdminProperty[]; onView: (id: number) => void }) {
    const text = useText();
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
                        <Button onClick={() => onView(p.id)} aria-label={text("Review {{title}}", { title: p.title })}>
                            <Eye size={14} aria-hidden="true" /> {text("View")}
                        </Button>
                    </td>
                </tr>
            ))}
        </DataTable>
    );
}

export function ReviewDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
    const text = useText();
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
            setError(text(`Write a note explaining why you ${action} this listing.`));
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
                <h2 className="font-serif text-2xl font-bold">{p?.title ?? text("Review listing")}</h2>
                <button type="button" onClick={onClose} aria-label={text("Close")}><X /></button>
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
                    <p className="mt-2 text-sm text-muted">{text("Owner")}: {p.owner_name} ({p.owner_email})</p>
                    <p className="mt-3 flex items-center gap-2">
                        <StatusBadge status={p.status} />
                        {p.verified_at && <StatusBadge status="verified" />}
                    </p>
                    <label className="mt-4 block text-sm font-medium">
                        {text("Review note (required to reject or archive)")}
                        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} className="field mt-1" />
                    </label>
                    {error && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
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
    const text = useText();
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
                        <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>{text("Previous")}</Button>
                        <span>{text("Page {{page}} of {{pages}}", { page, pages })}</span>
                        <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
                    </div>
                </>
            )}
            {selected !== null && <ReviewDialog id={selected} onClose={() => setSelected(null)} onChanged={reload} />}
        </>
    );
}

interface Field { name: string; label: string; rtl?: boolean; optional?: boolean; createOnly?: boolean; hint?: string }

const REFERENCE: Record<ReferenceKind, { title: string; fields: Field[]; columns: string[]; cells: (r: ReferenceRow, countries: Map<number, string>) => string[] }> = {
    countries: {
        title: "Countries",
        fields: [
            { name: "nameEn", label: "English name" }, { name: "nameAr", label: "Arabic name", rtl: true },
            { name: "code", label: "Code", hint: "2 letters, e.g. LB" }, { name: "currency", label: "Currency", hint: "3 letters, e.g. LBP" },
        ],
        columns: ["English name", "Arabic name", "Code", "Currency", "Cities"],
        cells: (r) => [r.name_en, r.name_ar, r.code ?? "", r.currency ?? "", String(r.usage_count)],
    },
    cities: {
        title: "Cities",
        fields: [
            { name: "countryId", label: "Country", createOnly: true },
            { name: "nameEn", label: "English name" }, { name: "nameAr", label: "Arabic name", rtl: true },
        ],
        columns: ["English name", "Arabic name", "Country", "Properties"],
        cells: (r, countries) => [r.name_en, r.name_ar, countries.get(r.country_id ?? 0) ?? "", String(r.usage_count)],
    },
    "property-types": {
        title: "Property types",
        fields: [
            { name: "nameEn", label: "English name" }, { name: "nameAr", label: "Arabic name", rtl: true },
            { name: "slug", label: "Slug", optional: true, hint: "Optional; built from the English name" },
        ],
        columns: ["English name", "Arabic name", "Slug", "Properties"],
        cells: (r) => [r.name_en, r.name_ar, r.slug ?? "", String(r.usage_count)],
    },
    amenities: {
        title: "Amenities",
        fields: [
            { name: "nameEn", label: "English name" }, { name: "nameAr", label: "Arabic name", rtl: true },
            { name: "slug", label: "Slug", optional: true, hint: "Optional; built from the English name" },
        ],
        columns: ["English name", "Arabic name", "Slug", "Properties"],
        cells: (r) => [r.name_en, r.name_ar, r.slug ?? "", String(r.usage_count)],
    },
};

const KINDS = Object.keys(REFERENCE) as ReferenceKind[];

function ReferenceData() {
    const text = useText();
    const [kind, setKind] = useState<ReferenceKind>("countries");
    const [editing, setEditing] = useState<ReferenceRow | null>(null);
    const [message, setMessage] = useState("");
    const [saving, setSaving] = useState(false);
    const config = REFERENCE[kind];
    const rows = useRequest(() => listReference(kind), kind);
    // Cities show and choose a country, so the country list is needed for that tab.
    const countryRows = useRequest(() => listReference("countries"), `countries-for-${kind}`);
    const countries = new Map((countryRows.data ?? []).map((c) => [c.id, c.name_en]));

    function switchKind(next: ReferenceKind) {
        setKind(next); setEditing(null); setMessage("");
    }

    async function submit(form: HTMLFormElement) {
        const data = new FormData(form);
        const body: Record<string, string | number> = {};
        for (const f of config.fields) {
            if (editing && f.createOnly) continue;
            const value = String(data.get(f.name) ?? "").trim();
            if (value === "" && f.optional) continue;
            if (value === "") return setMessage(text("{{field}} is required.", { field: text(f.label) }));
            body[f.name] = f.name === "countryId" ? Number(value) : value;
        }
        setSaving(true);
        try {
            await saveReference(kind, body, editing?.id);
            setMessage("");
            setEditing(null);
            form.reset();
            rows.reload();
            if (kind === "countries") countryRows.reload();
        } catch (error) {
            setMessage(errorMessage(error));
        } finally {
            setSaving(false);
        }
    }

    async function remove(row: ReferenceRow) {
        if (!window.confirm(text('Delete "{{name}}"? This cannot be undone.', { name: row.name_en }))) return;
        try {
            await deleteReference(kind, row.id);
            setMessage("");
            rows.reload();
            if (kind === "countries") countryRows.reload();
        } catch (error) {
            setMessage(errorMessage(error));
        }
    }

    const value = (f: Field): string => {
        if (!editing) return "";
        const map: Record<string, string | undefined> = {
            nameEn: editing.name_en, nameAr: editing.name_ar, code: editing.code, currency: editing.currency, slug: editing.slug,
        };
        return map[f.name] ?? "";
    };

    return (
        <>
            <div className="mb-4 flex flex-wrap gap-2">
                {KINDS.map((k) => (
                    <Button key={k} variant={k === kind ? "primary" : "outline"} onClick={() => switchKind(k)}>{REFERENCE[k].title}</Button>
                ))}
            </div>
            <form key={`${kind}-${editing?.id ?? "new"}`} className="mb-4 flex flex-wrap items-end gap-2"
                onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
                {config.fields.filter((f) => !(editing && f.createOnly)).map((f) => (
                    <label key={f.name} className="text-sm font-medium">
                        {text(f.label)}
                        {f.name === "countryId" ? (
                            <select name={f.name} className="field mt-1" defaultValue="">
                                <option value="" disabled>{text("Choose…")}</option>
                                {[...countries].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                            </select>
                        ) : (
                            <input name={f.name} defaultValue={value(f)} placeholder={f.hint && text(f.hint)} className="field mt-1"
                                {...(f.rtl ? { dir: "rtl", lang: "ar" } : {})} />
                        )}
                    </label>
                ))}
                <Button type="submit" variant="primary" className="py-2" disabled={saving}>{editing ? "Save" : "Add"}</Button>
                {editing && <Button type="button" onClick={() => { setEditing(null); setMessage(""); }}>Cancel</Button>}
            </form>
            {message && <Notice tone="error">{message}</Notice>}
            {rows.error && <Notice tone="error">{rows.error}</Notice>}
            {rows.loading && <Loading />}
            {!rows.loading && rows.data && rows.data.length === 0 && <EmptyState title={"Nothing here yet"} />}
            {!rows.loading && rows.data && rows.data.length > 0 && (
                <DataTable columns={[...config.columns, "Actions"]}>
                    {rows.data.map((row) => {
                        const cells = config.cells(row, countries);
                        return (
                            <tr key={row.id}>
                                {cells.map((cell, i) => (
                                    <td key={i} className={i === 0 ? "font-semibold" : ""} {...(i === 1 ? { dir: "rtl", lang: "ar" } : {})}>{cell}</td>
                                ))}
                                <td>
                                    <div className="flex gap-2">
                                        <Button onClick={() => { setEditing(row); setMessage(""); }}>Edit</Button>
                                        <Button variant="danger" disabled={row.usage_count > 0}
                                            title={row.usage_count > 0 ? text("In use, so it cannot be deleted") : undefined}
                                            onClick={() => void remove(row)}>Delete</Button>
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </DataTable>
            )}
        </>
    );
}

export default function ManageProperties() {
    const text = useText();
    const [tab, setTab] = useState<"listings" | "reference">("listings");

    return (
        <DashboardLayout role="admin" title="Properties" subtitle="Review listings and manage the reference data they use.">
            <div role="tablist" className="mb-5 flex gap-6 border-b border-line text-sm font-semibold">
                {([["listings", "Listing reviews"], ["reference", "Reference data"]] as const).map(([value, label]) => (
                    <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
                        className={`border-b-2 pb-2 ${tab === value ? "border-gold" : "border-transparent text-muted"}`}>
                        {text(label)}
                    </button>
                ))}
            </div>
            {tab === "listings" ? <Moderation /> : <ReferenceData />}
        </DashboardLayout>
    );
}
