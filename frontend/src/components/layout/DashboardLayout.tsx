/**
 * Shared workspace layout and data components (AQR-58). Customer, owner and admin
 * pages reuse it; the sidebar follows the role. Uses logical spacing (s/e, start/end)
 * so it mirrors correctly in Arabic (dir="rtl").
 */
import { BarChart3, Building2, Calculator, Flag, Home, Layers, LogIn, LogOut, Menu, Moon, Star, Sun, TrendingUp, User, X, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/useAuth";

export type Role = "admin" | "owner" | "customer";

type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean };

const calculators: NavItem[] = [
    { to: "/calculators/mortgage", label: "Mortgage", icon: Calculator },
    { to: "/calculators/investment", label: "Investment", icon: TrendingUp },
];

// Other modules add their own entries (My Listings, Messages, ...) here.
const NAV: Record<Role, NavItem[]> = {
    admin: [
        { to: "/admin", label: "Overview", icon: Home, end: true },
        { to: "/admin/users", label: "Users", icon: User },
        { to: "/admin/properties", label: "Properties", icon: Building2 },
        { to: "/admin/analytics", label: "Statistics", icon: BarChart3 },
        { to: "/admin/reports", label: "Reports", icon: Flag },
        { to: "/admin/subscriptions", label: "Subscriptions", icon: Layers },
        ...calculators,
        { to: "/profile", label: "Profile", icon: User },
    ],
    owner: [{ to: "/owner/subscription", label: "Subscription", icon: Layers }, { to: "/owner/featured", label: "Featured", icon: Star }, { to: "/owner/analytics", label: "Analytics", icon: BarChart3 }, ...calculators, { to: "/profile", label: "Profile", icon: User }],
    customer: [...calculators, { to: "/profile", label: "Profile", icon: User }],
};

const ROLE_NAME: Record<Role, string> = { admin: "Admin", owner: "Property Owner", customer: "Guest" };

/** Light/dark switch. index.html applies the saved choice before the page draws; this changes and saves it. */
export function ThemeToggle() {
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
            aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>
            {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>
    );
}

export default function DashboardLayout({ role, title, subtitle, action, children }: {
    role: Role;
    title: string;
    subtitle?: string;
    action?: ReactNode;
    children: ReactNode;
}) {
    const [open, setOpen] = useState(false);
    const { logout, user } = useAuth();
    const navigate = useNavigate();
    // The menu follows who is signed in, so it is the same on every page. The `role` prop
    // is only the fallback for the moment before the account has loaded.
    const menuRole: Role = user?.role ?? role;

    useEffect(() => {
        document.title = `${title} — AQARIVO`;
    }, [title]);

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
                <div className="flex items-center gap-3 px-5 py-6">
                    <svg viewBox="0 0 32 32" className="h-8 w-8 text-gold" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M3 30V14l8-4v20M11 30V4l9 5v21M20 30V15l9 4v11M1 30h30" />
                    </svg>
                    <span className="font-serif text-xl tracking-wide">AQARIVO</span>
                </div>
                <nav aria-label="Main" className="space-y-1 pb-4 pe-2">
                    {NAV[menuRole].filter((item) => user || item.to !== "/profile").map(({ to, label, icon: Icon, end }) => (
                        <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}
                            className={({ isActive }) =>
                                `flex items-center gap-4 border-s-4 px-5 py-3 text-sm font-medium ${isActive ? "border-gold bg-white/10" : "border-transparent text-white/85 hover:bg-white/5"}`
                            }>
                            <Icon size={18} aria-hidden="true" />
                            {label}
                        </NavLink>
                    ))}
                </nav>
            </aside>

            <div className="min-w-0 flex-1">
                <header className="flex items-center justify-between gap-3 px-5 pt-4 md:justify-end md:px-8">
                    <button type="button" className="md:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open}>
                        {open ? <X /> : <Menu />}
                    </button>
                    <div className="flex items-center gap-5 text-sm">
                        <ThemeToggle />
                        {user ? (
                            <>
                            <span className="flex items-center gap-2">
                                <span className="grid h-7 w-7 place-items-center rounded-full bg-muted text-white">
                                    <User size={16} aria-hidden="true" />
                                </span>
                                {user?.full_name || ROLE_NAME[menuRole]}
                            </span>
                            <button type="button" onClick={() => void handleLogout()}
                                className="flex items-center gap-1 text-muted hover:text-ink"
                                aria-label="Sign out">
                                <LogOut size={17} aria-hidden="true" />
                                <span className="hidden sm:inline">Sign out</span>
                            </button>
                            </>
                        ) : (
                            // Calculators are public: a visitor gets a way in, not a "Sign out" button.
                            <Link to="/login" className="flex items-center gap-1 text-muted hover:text-ink">
                                <LogIn size={17} aria-hidden="true" />
                                Sign in
                            </Link>
                        )}
                    </div>
                </header>

                <main className="px-5 pb-12 pt-3 md:px-8">
                    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <h1 className="font-serif text-3xl font-bold">{title}</h1>
                            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
                        </div>
                        {action}
                    </div>
                    {children}
                </main>
            </div>
        </div>
    );
}

export function StatCard({ icon: Icon, value, label }: { icon: LucideIcon; value: number | string; label: string }) {
    return (
        <div className="flex items-center gap-5 rounded border border-line px-5 py-4">
            <Icon size={28} strokeWidth={1.5} className="text-gold" aria-hidden="true" />
            <div>
                <p className="font-serif text-2xl font-bold">{typeof value === "number" ? value.toLocaleString("en-US") : value}</p>
                <p className="text-sm text-muted">{label}</p>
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
};

export function StatusBadge({ status }: { status: string }) {
    return (
        <span className={`inline-block rounded px-2.5 py-1 text-xs font-semibold capitalize ${BADGE[status] ?? "bg-sand text-muted"}`}>
            {status}
        </span>
    );
}

/** `compact` is for tables of a few short columns, which must fit a narrow space without scrolling. */
export function DataTable({ columns, children, compact = false }: { columns: string[]; children: ReactNode; compact?: boolean }) {
    return (
        <div className="overflow-x-auto rounded border border-line">
            <table className={`w-full text-sm ${compact ? "" : "min-w-[640px]"}`}>
                <thead className="bg-sand">
                    <tr>
                        {columns.map((column) => (
                            <th key={column} scope="col" className="px-3 py-2 text-start text-xs font-semibold">{column}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-line [&_td]:px-3 [&_td]:py-2.5">{children}</tbody>
            </table>
        </div>
    );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "error" }) {
    return (
        <p role={tone === "error" ? "alert" : "status"}
            className={`mb-4 rounded border px-4 py-2 text-sm ${tone === "error" ? "border-red-300 bg-red-50 text-red-800" : "border-gold/40 bg-sand"}`}>
            {children}
        </p>
    );
}
