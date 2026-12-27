/**
 * Shared workspace layout and data components (AQR-58). Customer, owner and admin
 * pages reuse it; the sidebar follows the role. Uses logical spacing (s/e, start/end)
 * so it mirrors correctly in Arabic (dir="rtl").
 */
import { BarChart3, Bell, Building2, Calculator, CalendarDays, Flag, Heart, Home, Layers, LogIn, LogOut, Menu, MessageSquare, Moon, Search, Star, Sun, TrendingUp, User, X, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useLocale, useText } from "../../api";
import { useMember } from "../../context/member-context";
import { useAuth } from "../../context/useAuth";
import type { Unread } from "../../services/community-service";

export type Role = "admin" | "owner" | "customer";

/** `unread` names the counter shown next to the entry. */
type NavItem = { to: string; label: string; ar: string; icon: LucideIcon; end?: boolean; unread?: keyof Unread };

const calculators: NavItem[] = [
    { to: "/calculators/mortgage", label: "Mortgage", ar: "الرهن العقاري", icon: Calculator },
    { to: "/calculators/investment", label: "Investment", ar: "الاستثمار", icon: TrendingUp },
];

const profile: NavItem = { to: "/profile", label: "Profile", ar: "الملف الشخصي", icon: User };

const communication: NavItem[] = [
    { to: "/account/viewings", label: "Viewings", ar: "المعاينات", icon: CalendarDays },
    { to: "/account/messages", label: "Messages", ar: "الرسائل", icon: MessageSquare, unread: "messages" },
    { to: "/account/notifications", label: "Notifications", ar: "الإشعارات", icon: Bell, unread: "notifications" },
];

const NAV: Record<Role, NavItem[]> = {
    admin: [
        { to: "/admin", label: "Overview", ar: "نظرة عامة", icon: Home, end: true },
        { to: "/admin/users", label: "Users", ar: "المستخدمون", icon: User },
        { to: "/admin/properties", label: "Properties", ar: "العقارات", icon: Building2 },
        { to: "/admin/analytics", label: "Statistics", ar: "الإحصاءات", icon: BarChart3 },
        { to: "/admin/reports", label: "Reports", ar: "البلاغات", icon: Flag },
        { to: "/admin/subscriptions", label: "Subscriptions", ar: "الاشتراكات", icon: Layers },
        ...calculators,
        profile,
    ],
    owner: [
        { to: "/owner", label: "My Listings", ar: "عقاراتي", icon: Building2, end: true },
        ...communication,
        { to: "/owner/subscription", label: "Subscription", ar: "الاشتراك", icon: Layers },
        { to: "/owner/featured", label: "Featured", ar: "الإعلانات المميزة", icon: Star },
        { to: "/owner/analytics", label: "Analytics", ar: "التحليلات", icon: BarChart3 },
        ...calculators,
        profile,
    ],
    customer: [
        { to: "/account", label: "Overview", ar: "نظرة عامة", icon: Home, end: true },
        { to: "/account/saved", label: "Saved Properties", ar: "العقارات المحفوظة", icon: Heart },
        { to: "/account/searches", label: "Saved Searches", ar: "عمليات البحث", icon: Search },
        ...communication,
        ...calculators,
        profile,
    ],
};

/** Light/dark switch. index.html applies the saved choice before the page draws; this changes and saves it. */
export function ThemeToggle() {
    const { t } = useLocale();
    const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");

    function toggle() {
        const theme = dark ? "light" : "dark";
        document.documentElement.dataset.theme = theme;
        try {
            localStorage.setItem("theme", theme);
        } catch {
            // Storage can be blocked; the theme still applies until the page is closed.
        }
        setDark(!dark);
    }

    return (
        <button type="button" onClick={toggle} className="text-muted hover:text-ink"
            aria-label={dark ? t("Switch to light theme", "المظهر الفاتح") : t("Switch to dark theme", "المظهر الداكن")}>
            {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>
    );
}

export function LanguageToggle() {
    const { ar, t, i18n } = useLocale();
    return (
        <button type="button" lang={ar ? "en" : "ar"} onClick={() => void i18n.changeLanguage(ar ? "en" : "ar")} className="text-muted hover:text-ink">
            {t("العربية", "English")}
        </button>
    );
}

/** Text given to the components in this file is translated here (utils/arabic.ts). `hideHeading` is for pages that show their own heading. */
export default function DashboardLayout({ role, title, subtitle, action, hideHeading = false, children }: {
    role: Role;
    title: string;
    subtitle?: string;
    action?: ReactNode;
    hideHeading?: boolean;
    children: ReactNode;
}) {
    const [open, setOpen] = useState(false);
    const { t } = useLocale();
    const text = useText();
    const { logout, user } = useAuth();
    const { unread } = useMember();
    const navigate = useNavigate();
    // The menu follows who is signed in, so it is the same on every page. The `role` prop
    // is only the fallback for the moment before the account has loaded.
    const menuRole: Role = user?.role ?? role;

    useEffect(() => {
        document.title = `${text(title)} — AQARIVO`;
    }, [title, text]);

    async function handleLogout() {
        try {
            await logout();
        } catch {
            // Local auth state is cleared by AuthContext even if logout fails.
        } finally {
            navigate("/login", { replace: true });
        }
    }

    return (
        <div className="min-h-screen md:flex">
            <aside className={`${open ? "block" : "hidden"} bg-navy text-white md:block md:w-52 md:shrink-0`}>
                <Link to="/" className="flex items-center gap-3 px-5 py-6">
                    <svg viewBox="0 0 32 32" className="h-8 w-8 text-gold" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M3 30V14l8-4v20M11 30V4l9 5v21M20 30V15l9 4v11M1 30h30" />
                    </svg>
                    <span className="font-serif text-xl tracking-wide">AQARIVO</span>
                </Link>
                <nav aria-label={t("Main", "الرئيسية")} className="space-y-1 pb-4 pe-2">
                    {NAV[menuRole].filter((item) => user || item.to !== "/profile").map(({ to, label, ar, icon: Icon, end, unread: counter }) => (
                        <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}
                            className={({ isActive }) =>
                                `flex items-center gap-4 border-s-4 px-5 py-3 text-sm font-medium ${isActive ? "border-gold bg-white/10" : "border-transparent text-white/85 hover:bg-white/5"}`
                            }>
                            <Icon size={18} aria-hidden="true" />
                            {t(label, ar)}
                            {counter && unread[counter] > 0 && (
                                <span className="ms-auto rounded-full bg-gold px-2 text-xs text-navy">{unread[counter]}</span>
                            )}
                        </NavLink>
                    ))}
                </nav>
            </aside>

            <div className="min-w-0 flex-1">
                <header className="flex items-center justify-between gap-3 px-5 pt-4 md:justify-end md:px-8">
                    <button type="button" className="md:hidden" onClick={() => setOpen(!open)} aria-label={t("Toggle menu", "القائمة")} aria-expanded={open}>
                        {open ? <X /> : <Menu />}
                    </button>
                    <div className="flex items-center gap-5 text-sm">
                        <Link to="/properties" className="hidden text-muted hover:text-ink sm:inline">{t("Explore Properties", "استكشف العقارات")}</Link>
                        <LanguageToggle />
                        <ThemeToggle />
                        {user ? (
                            <>
                            <span className="flex items-center gap-2">
                                <span className="grid h-7 w-7 place-items-center rounded-full bg-muted text-white">
                                    <User size={16} aria-hidden="true" />
                                </span>
                                {user.full_name}
                            </span>
                            <button type="button" onClick={() => void handleLogout()}
                                className="flex items-center gap-1 text-muted hover:text-ink"
                                aria-label={t("Sign out", "تسجيل الخروج")}>
                                <LogOut size={17} aria-hidden="true" />
                                <span className="hidden sm:inline">{t("Sign out", "تسجيل الخروج")}</span>
                            </button>
                            </>
                        ) : (
                            // Calculators are public: a visitor gets a way in, not a "Sign out" button.
                            <Link to="/login" className="flex items-center gap-1 text-muted hover:text-ink">
                                <LogIn size={17} aria-hidden="true" />
                                {t("Sign in", "تسجيل الدخول")}
                            </Link>
                        )}
                    </div>
                </header>

                <main className="px-5 pb-12 pt-3 md:px-8">
                    {!hideHeading && (
                        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                            <div>
                                <h1 className="font-serif text-3xl font-bold">{text(title)}</h1>
                                {subtitle && <p className="mt-1 text-sm text-muted">{text(subtitle)}</p>}
                            </div>
                            {action}
                        </div>
                    )}
                    {children}
                </main>
            </div>
        </div>
    );
}

export function StatCard({ icon: Icon, value, label }: { icon: LucideIcon; value: number | string; label: string }) {
    const text = useText();
    return (
        <div className="flex items-center gap-5 rounded border border-line px-5 py-4">
            <Icon size={28} strokeWidth={1.5} className="text-gold" aria-hidden="true" />
            <div>
                <p className="font-serif text-2xl font-bold">{typeof value === "number" ? value.toLocaleString("en-US") : value}</p>
                <p className="text-sm text-muted">{text(label)}</p>
            </div>
        </div>
    );
}

const BADGE: Record<string, string> = {
    pending: "bg-amber-100 text-amber-900",
    "awaiting payment": "bg-amber-100 text-amber-900",
    paid: "bg-emerald-100 text-emerald-900",
    failed: "bg-red-100 text-red-900",
    reviewing: "bg-amber-100 text-amber-900",
    approved: "bg-emerald-100 text-emerald-900",
    active: "bg-emerald-100 text-emerald-900",
    verified: "bg-emerald-100 text-emerald-900",
    resolved: "bg-emerald-100 text-emerald-900",
    rejected: "bg-red-100 text-red-900",
    suspended: "bg-red-100 text-red-900",
    confirmed: "bg-emerald-100 text-emerald-900",
    completed: "bg-emerald-100 text-emerald-900",
};

export function StatusBadge({ status }: { status: string }) {
    const text = useText();
    return (
        <span className={`inline-block rounded px-2.5 py-1 text-xs font-semibold capitalize ${BADGE[status] ?? "bg-sand text-muted"}`}>
            {text(status)}
        </span>
    );
}

/** `compact` is for tables of a few short columns, which must fit a narrow space without scrolling. */
export function DataTable({ columns, children, compact = false }: { columns: string[]; children: ReactNode; compact?: boolean }) {
    const text = useText();
    return (
        <div className="overflow-x-auto rounded border border-line">
            <table className={`w-full text-sm ${compact ? "" : "min-w-[640px]"}`}>
                <thead className="bg-sand">
                    <tr>
                        {columns.map((column) => (
                            <th key={column} scope="col" className="px-3 py-2 text-start text-xs font-semibold">{text(column)}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-line [&_td]:px-3 [&_td]:py-2.5">{children}</tbody>
            </table>
        </div>
    );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "error" }) {
    const text = useText();
    return (
        <p role={tone === "error" ? "alert" : "status"}
            className={`mb-4 rounded border px-4 py-2 text-sm ${tone === "error" ? "border-red-300 bg-red-50 text-red-800" : "border-gold/40 bg-sand"}`}>
            {typeof children === "string" ? text(children) : children}
        </p>
    );
}
