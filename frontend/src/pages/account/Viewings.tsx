import { useState } from "react";
import { Link } from "react-router-dom";

import { useLocale } from "../../api";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { Notice, StatusBadge } from "../../components/layout/DashboardLayout";
import { useMember } from "../../context/member-context";
import { useAuth } from "../../context/useAuth";
import { useRequest } from "../../hooks/useRequest";
import { errorMessage } from "../../services/api";
import { getAppointments, setAppointmentStatus, type Appointment, type AppointmentStatus } from "../../services/community-service";
import { formatDateTime } from "../../utils/formatDate";

/** Viewing requests: customers follow and cancel theirs, owners answer them. */
export default function Viewings() {
    const { ar, t } = useLocale();
    const { user } = useAuth();
    const { live } = useMember();
    const { data, error, reload } = useRequest(getAppointments, `appointments-${live.appointment}`);
    const [failure, setFailure] = useState("");
    const [busy, setBusy] = useState(false);
    const [now] = useState(() => Date.now());
    const isOwner = user?.role === "owner";

    async function change(id: number, status: AppointmentStatus) {
        setFailure("");
        setBusy(true);
        try {
            await setAppointmentStatus(id, status);
            reload();
        } catch (e) {
            setFailure(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }

    // The same rules as the API, so only buttons that can work are shown
    function actions(item: Appointment) {
        const started = Date.parse(item.starts_at) <= now;
        const ended = Date.parse(item.ends_at) <= now;
        const list: { status: AppointmentStatus; label: string; variant: "primary" | "danger" }[] = [];

        if (isOwner && item.status === "pending") {
            if (!started) list.push({ status: "confirmed", label: t("Confirm", "تأكيد"), variant: "primary" });
            list.push({ status: "rejected", label: t("Decline", "رفض"), variant: "danger" });
        }
        if (isOwner && item.status === "confirmed" && ended) {
            list.push({ status: "completed", label: t("Mark completed", "تمت المعاينة"), variant: "primary" });
        }
        if (!ended && (item.status === "confirmed" || (item.status === "pending" && !isOwner))) {
            list.push({ status: "cancelled", label: t("Cancel viewing", "إلغاء المعاينة"), variant: "danger" });
        }
        return list;
    }

    return (
        <DashboardLayout role={isOwner ? "owner" : "customer"} title={t("Viewings", "المعاينات")}
            subtitle={isOwner
                ? t("Confirm or decline requests for your properties.", "أكّد أو ارفض طلبات معاينة عقاراتك.")
                : t("Follow the viewings you requested.", "تابع المعاينات التي طلبتها.")}>
            {(error || failure) && <Notice tone="error">{error ?? failure}</Notice>}
            {!data && !error && <Loading />}
            {data?.length === 0 && (
                <EmptyState title={t("No viewings yet", "لا توجد معاينات بعد")}>
                    {isOwner
                        ? t("Requests from customers appear here.", "تظهر طلبات العملاء هنا.")
                        : t("Open a property and choose Book a viewing.", "افتح عقاراً واختر «احجز معاينة».")}
                </EmptyState>
            )}
            <ul className="space-y-3">
                {data?.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center gap-4 rounded border border-line px-5 py-4">
                        <div className="min-w-56 flex-1">
                            <p className="font-semibold">{formatDateTime(item.starts_at, ar)}</p>
                            <Link to={`/properties/${item.property_id}`} className="hover:underline" dir="auto">{item.title}</Link>
                            <p className="text-sm text-muted">
                                {t(item.city_name_en, item.city_name_ar)} · {isOwner ? t("Customer", "العميل") : t("Owner", "المالك")}: {item.other_name}
                            </p>
                            {item.note && <p className="mt-1 text-sm" dir="auto">{item.note}</p>}
                        </div>
                        <StatusBadge status={item.status} />
                        <div className="flex flex-wrap gap-2">
                            {actions(item).map(({ status, label, variant }) => (
                                <Button key={status} variant={variant} disabled={busy} onClick={() => {
                                    if (variant === "primary" || window.confirm(`${label}?`)) void change(item.id, status);
                                }}>
                                    {label}
                                </Button>
                            ))}
                        </div>
                    </li>
                ))}
            </ul>
        </DashboardLayout>
    );
}
