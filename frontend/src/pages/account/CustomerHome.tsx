import { CalendarDays, Heart, MessageSquare } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { useLocale } from "../../api";
import Loading from "../../components/common/Loading";
import DashboardLayout, { Notice, StatCard, StatusBadge } from "../../components/layout/DashboardLayout";
import { useMember } from "../../context/member-context";
import { useAuth } from "../../context/useAuth";
import { useRequest } from "../../hooks/useRequest";
import { getAppointments, getConversations, getFavorites, type Appointment } from "../../services/community-service";
import { formatDateTime } from "../../utils/formatDate";

const isUpcoming = (item: Appointment) =>
    ["pending", "confirmed"].includes(item.status) && Date.parse(item.ends_at) > Date.now();

function Panel({ title, to, empty, children }: { title: string; to: string; empty: string; children: ReactNode[] }) {
    const { t } = useLocale();
    return (
        <section className="rounded border border-line p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="font-serif text-xl font-bold">{title}</h2>
                <Link to={to} className="text-sm text-muted underline hover:text-ink">{t("View all", "عرض الكل")}</Link>
            </div>
            {children.length ? <ul className="divide-y divide-line">{children}</ul> : <p className="py-4 text-sm text-muted">{empty}</p>}
        </section>
    );
}

/** The customer's first page: saved properties, upcoming viewings and recent messages. */
export default function CustomerHome() {
    const { ar, t, money } = useLocale();
    const { user } = useAuth();
    const { live, unread } = useMember();
    const { data, error } = useRequest(
        () => Promise.all([getFavorites(), getAppointments(), getConversations()]),
        `home-${live.message}-${live.appointment}`,
    );
    const [favorites, appointments, conversations] = data ?? [[], [], []];
    const upcoming = appointments.filter(isUpcoming).sort((a, b) => a.starts_at.localeCompare(b.starts_at));

    return (
        <DashboardLayout role="customer" title={t(`Welcome, ${user?.full_name ?? ""}`, `أهلاً، ${user?.full_name ?? ""}`)}
            subtitle={t("Your saved properties, viewings and messages.", "عقاراتك المحفوظة ومعايناتك ورسائلك.")}>
            {error && <Notice tone="error">{error}</Notice>}
            {!data && !error && <Loading />}
            {data && (
                <>
                    <div className="mb-5 grid gap-4 sm:grid-cols-3">
                        <StatCard icon={Heart} label={t("Saved properties", "عقارات محفوظة")} value={favorites.length} />
                        <StatCard icon={CalendarDays} label={t("Upcoming viewings", "معاينات قادمة")} value={upcoming.length} />
                        <StatCard icon={MessageSquare} label={t("Unread messages", "رسائل غير مقروءة")} value={unread.messages} />
                    </div>
                    <div className="grid gap-4 xl:grid-cols-3">
                        <Panel title={t("Saved Properties", "العقارات المحفوظة")} to="/account/saved" empty={t("Use the heart on a property to save it.", "استخدم القلب لحفظ عقار.")}>
                            {favorites.slice(0, 3).map((item) => (
                                <li key={item.id} className="py-3">
                                    <Link to={`/properties/${item.id}`} className="font-semibold hover:underline" dir="auto">{item.title}</Link>
                                    <p className="text-sm text-muted">{t(item.city_name_en, item.city_name_ar)} · {money(item)}</p>
                                </li>
                            ))}
                        </Panel>
                        <Panel title={t("Upcoming Viewings", "المعاينات القادمة")} to="/account/viewings" empty={t("No viewings are planned.", "لا توجد معاينات قادمة.")}>
                            {upcoming.slice(0, 3).map((item) => (
                                <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                                    <div>
                                        <p className="font-semibold" dir="auto">{item.title}</p>
                                        <p className="text-sm text-muted">{formatDateTime(item.starts_at, ar)}</p>
                                    </div>
                                    <StatusBadge status={item.status} />
                                </li>
                            ))}
                        </Panel>
                        <Panel title={t("Messages", "الرسائل")} to="/account/messages" empty={t("Contact an owner from a property page.", "راسل المالك من صفحة العقار.")}>
                            {conversations.slice(0, 3).map((item) => (
                                <li key={item.id} className="py-3">
                                    <Link to={`/account/messages/${item.id}`} className="font-semibold hover:underline" dir="auto">{item.other_name}</Link>
                                    <p className={`truncate text-sm ${item.unread ? "font-semibold" : "text-muted"}`} dir="auto">{item.last_message ?? item.title}</p>
                                </li>
                            ))}
                        </Panel>
                    </div>
                </>
            )}
        </DashboardLayout>
    );
}
