import { Building2, Clock, Star } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import Button from "../components/common/Button";
import EmptyState from "../components/common/EmptyState";
import Loading from "../components/common/Loading";
import DashboardLayout, { DataTable, Notice, StatCard, StatusBadge } from "../components/layout/DashboardLayout";
import { useRequest } from "../hooks/useRequest";
import { errorMessage } from "../services/api";
import {
    PROMOTION_DAYS, featureListing, getFeaturedOverview, unfeatureListing, type FeaturedListing,
} from "../services/featuredProperties-service";

const money = (amount: number, currency: string) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "code", maximumFractionDigits: 0 }).format(amount);
const date = (value: string) => new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Owner: promote approved listings within the plan's featured quota. */
export default function FeaturedProperties() {
    const overview = useRequest(getFeaturedOverview, "featured");
    const [days, setDays] = useState(7);
    const [busy, setBusy] = useState<number | null>(null);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const quota = overview.data?.quota;
    const options = PROMOTION_DAYS.filter((d) => d <= (quota?.max_days ?? 0));
    // Never offer more days than the plan allows; fall back to the longest allowed.
    const chosen = options.includes(days) ? days : options[options.length - 1] ?? 0;
    const canStart = !!quota && quota.remaining > 0 && chosen > 0;

    async function run(listing: FeaturedListing, action: "feature" | "remove") {
        setError("");
        setMessage("");
        if (action === "remove" && !window.confirm(`Stop promoting "${listing.title}"?`)) return;
        setBusy(listing.id);
        try {
            if (action === "feature") await featureListing(listing.id, chosen);
            else await unfeatureListing(listing.id);
            setMessage(action === "feature" ? `"${listing.title}" is now featured for ${chosen} days.` : `"${listing.title}" is no longer featured.`);
            overview.reload();
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(null);
        }
    }

    const why = (listing: FeaturedListing) => {
        if (listing.availability !== "available") return `A ${listing.availability} listing cannot be featured`;
        if (!quota || quota.limit === 0) return "Your plan has no featured placements";
        if (quota.remaining === 0) return "You have used all your featured placements";
        if (chosen === 0) return "Your plan ends too soon to start a promotion";
        return undefined;
    };

    return (
        <DashboardLayout role="owner" title="Featured Listings" subtitle="Promote your approved listings on the marketplace, within your plan.">
            {message && <Notice>{message}</Notice>}
            {error && <Notice tone="error">{error}</Notice>}
            {overview.error && <Notice tone="error">{overview.error}</Notice>}
            {overview.loading && !overview.data && <Loading />}

            {quota && (
                <>
                    <div className="mb-5 grid gap-4 sm:grid-cols-3">
                        <StatCard icon={Star} label={`Featured used (${quota.plan.name} plan)`} value={`${quota.used} / ${quota.limit}`} />
                        <StatCard icon={Building2} label="Placements left" value={quota.remaining} />
                        <StatCard icon={Clock} label="Longest promotion now" value={quota.max_days ? `${quota.max_days} days` : "None"} />
                    </div>

                    {quota.limit === 0 && (
                        <Notice>
                            Your {quota.plan.name} plan does not include featured placements.{" "}
                            <Link to="/owner/subscription" className="font-semibold underline">See plans</Link>
                        </Notice>
                    )}

                    {quota.limit > 0 && options.length > 0 && (
                        <label className="mb-4 block max-w-48 text-sm font-medium">
                            Promotion length
                            <select className="field mt-1" value={chosen} onChange={(e) => setDays(Number(e.target.value))}>
                                {options.map((d) => <option key={d} value={d}>{d} days</option>)}
                            </select>
                        </label>
                    )}

                    {overview.data!.listings.length === 0 ? (
                        <EmptyState title="No approved listings yet" />
                    ) : (
                        <DataTable columns={["Listing", "City", "Price", "Promotion", "Actions"]}>
                            {overview.data!.listings.map((l) => (
                                <tr key={l.id}>
                                    <td className="font-semibold">{l.title}</td>
                                    <td>{l.city_en}</td>
                                    <td>{money(l.price, l.currency)}</td>
                                    <td>
                                        {l.is_featured && l.featured_until
                                            ? <span className="flex items-center gap-2"><StatusBadge status="active" /> until {date(l.featured_until)}</span>
                                            : <span className="text-muted">Not featured</span>}
                                    </td>
                                    <td>
                                        {l.is_featured ? (
                                            <Button variant="danger" disabled={busy === l.id} onClick={() => void run(l, "remove")}>Remove</Button>
                                        ) : (
                                            <Button variant="primary" disabled={busy === l.id || !canStart || l.availability !== "available"}
                                                title={why(l)} onClick={() => void run(l, "feature")}>Feature</Button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </DataTable>
                    )}
                    <p className="mt-3 text-xs text-muted">
                        A promotion ends by itself on its end date and never runs past your subscription. Rejecting or archiving a listing also ends it.
                    </p>
                </>
            )}
        </DashboardLayout>
    );
}
