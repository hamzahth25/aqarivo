import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { useLocale } from "../../api";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { Notice } from "../../components/layout/DashboardLayout";
import { useMember } from "../../context/member-context";
import { useAuth } from "../../context/useAuth";
import { useRequest } from "../../hooks/useRequest";
import { errorMessage } from "../../services/api";
import {
    getNotifications, markAllNotificationsRead, markNotificationRead, type AppNotification,
} from "../../services/community-service";
import { formatDateTime } from "../../utils/formatDate";

/** The API stores notification titles in English. */
const ARABIC_TITLES: Record<string, string> = {
    "New message": "رسالة جديدة",
    "Viewing requested": "طلب معاينة جديد",
    "Viewing confirmed": "تم تأكيد المعاينة",
    "Viewing rejected": "رُفض طلب المعاينة",
    "Viewing cancelled": "أُلغيت المعاينة",
    "Viewing completed": "اكتملت المعاينة",
    "Price changed": "تغيّر السعر",
    "New match for your saved search": "عقار جديد يطابق بحثك المحفوظ",
    "Subscription activated": "تم تفعيل الاشتراك",
};

function targetOf({ type, payload }: AppNotification) {
    if (type === "message") return `/account/messages/${payload.conversationId}`;
    if (type === "appointment") return "/account/viewings";
    if (type === "subscription") return "/owner/subscription";
    if (type === "property_review") return `/owner/${payload.propertyId}`;
    return `/properties/${payload.propertyId}`;
}

export default function Notifications() {
    const { ar, t } = useLocale();
    const { user } = useAuth();
    const { live, unread, reloadUnread } = useMember();
    const navigate = useNavigate();
    const [page, setPage] = useState(1);
    const [failure, setFailure] = useState("");
    const { data, error, reload } = useRequest(() => getNotifications(page), `notifications-${page}-${live.notification}`);
    const pages = data?.meta.total_pages ?? 1;

    async function markAll() {
        try {
            await markAllNotificationsRead();
            reload();
            reloadUnread();
        } catch (e) {
            setFailure(errorMessage(e));
        }
    }

    async function open(item: AppNotification) {
        // Opening the page matters more than the read mark
        if (!item.read_at) await markNotificationRead(item.id).catch(() => undefined);
        reloadUnread();
        navigate(targetOf(item));
    }

    return (
        <DashboardLayout role={user?.role ?? "customer"} title={t("Notifications", "الإشعارات")}
            action={unread.notifications > 0 && <Button onClick={() => void markAll()}>{t("Mark all as read", "تعليم الكل كمقروء")}</Button>}>
            {(error || failure) && <Notice tone="error">{error ?? failure}</Notice>}
            {!data && !error && <Loading />}
            {data?.items.length === 0 && <EmptyState title={t("No notifications yet", "لا توجد إشعارات بعد")} />}
            {!!data?.items.length && (
                <ul className="divide-y divide-line rounded border border-line">
                    {data.items.map((item) => (
                        <li key={item.id}>
                            <button type="button" onClick={() => void open(item)}
                                className={`flex w-full flex-wrap justify-between gap-3 px-5 py-4 text-start hover:bg-sand ${item.read_at ? "" : "bg-sand/50"}`}>
                                <span className="min-w-0">
                                    <span className={`block ${item.read_at ? "" : "font-semibold"}`}>
                                        {ar ? ARABIC_TITLES[item.title] ?? item.title : item.title}
                                        {!item.read_at && <span className="sr-only"> {t("(unread)", "(غير مقروء)")}</span>}
                                    </span>
                                    <span className="block text-sm text-muted" dir="auto">{item.body}</span>
                                </span>
                                <time dateTime={item.created_at} className="text-sm text-muted">{formatDateTime(item.created_at, ar)}</time>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {pages > 1 && (
                <div className="mt-4 flex items-center justify-center gap-3 text-sm">
                    <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("Previous", "السابق")}</Button>
                    {page} / {pages}
                    <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>{t("Next", "التالي")}</Button>
                </div>
            )}
        </DashboardLayout>
    );
}
