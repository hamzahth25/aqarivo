import { useState } from "react";
import { Link } from "react-router-dom";

import { useLocale } from "../../api";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { Notice } from "../../components/layout/DashboardLayout";
import { useRequest } from "../../hooks/useRequest";
import { errorMessage } from "../../services/api";
import { deleteSearch, getSavedSearches, setSearchAlerts } from "../../services/community-service";
import { formatDateTime } from "../../utils/formatDate";

export default function SavedSearches() {
    const { ar, t } = useLocale();
    const { data, error, reload } = useRequest(getSavedSearches, "searches");
    const [failure, setFailure] = useState("");

    async function run(action: Promise<unknown>) {
        setFailure("");
        try {
            await action;
            reload();
        } catch (e) {
            setFailure(errorMessage(e));
        }
    }

    return (
        <DashboardLayout role="customer" title={t("Saved Searches", "عمليات البحث المحفوظة")}
            subtitle={t("Alerts tell you when a new listing matches.", "تخبرك التنبيهات عند نشر إعلان جديد مطابق.")}>
            {(error || failure) && <Notice tone="error">{error ?? failure}</Notice>}
            {!data && !error && <Loading />}
            {data?.length === 0 && (
                <EmptyState title={t("No saved searches yet", "لا توجد عمليات بحث محفوظة")}>
                    <Link to="/properties" className="underline">{t("Choose filters, then save the search", "اختر الفلاتر ثم احفظ البحث")}</Link>
                </EmptyState>
            )}
            <ul className="space-y-3">
                {data?.map((search) => (
                    <li key={search.id} className="flex flex-wrap items-center gap-4 rounded border border-line px-5 py-4">
                        <div className="min-w-48 flex-1">
                            <Link to={`/properties?${new URLSearchParams(search.filters)}`} className="font-semibold hover:underline" dir="auto">{search.name}</Link>
                            <p className="text-sm text-muted">{t("Saved", "حُفظ")} {formatDateTime(search.created_at, ar)}</p>
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={search.alerts_enabled}
                                onChange={(event) => void run(setSearchAlerts(search.id, event.target.checked))} />
                            {t("Alerts", "تنبيهات")}
                        </label>
                        <Button variant="danger" onClick={() => {
                            if (window.confirm(t("Delete this search?", "حذف هذا البحث؟"))) void run(deleteSearch(search.id));
                        }}>
                            {t("Delete", "حذف")}
                        </Button>
                    </li>
                ))}
            </ul>
        </DashboardLayout>
    );
}
