// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/context/useAuth", () => ({ useAuth: vi.fn() }));
vi.mock("../src/services/analytics-service", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../src/services/analytics-service")>()),
    getPlatformStats: vi.fn(),
}));
vi.mock("../src/services/admin-service", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../src/services/admin-service")>()),
    listProperties: vi.fn(),
}));
vi.mock("../src/services/payments-service", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../src/services/payments-service")>()),
    listAllPayments: vi.fn(),
}));
vi.mock("../src/services/subscriptionPlans-service", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../src/services/subscriptionPlans-service")>()),
    listAllPlans: vi.fn().mockResolvedValue([]),
}));

import SubscriptionCard from "../src/components/business/SubscriptionCard";
import ProtectedRoute from "../src/routes/ProtectedRoute";
import { useAuth } from "../src/context/useAuth";
import AdminDashboard from "../src/pages/admin/AdminDashboard";
import PlatformAnalytics from "../src/pages/admin/PlatformAnalytics";
import Subscriptions from "../src/pages/Subscriptions";
import * as admin from "../src/services/admin-service";
import * as analytics from "../src/services/analytics-service";
import * as payments from "../src/services/payments-service";

// jsdom has no ResizeObserver; the charts use it to fit their width.
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

function signIn(role: "customer" | "owner" | "admin" | null) {
    vi.mocked(useAuth).mockReturnValue({
        user: role ? { id: 1, full_name: "Test User", email: "u@test.local", phone: null, avatar_url: null, business_name: null, role, status: "active" } : null,
        loading: false,
        isAuthenticated: role !== null,
        login: vi.fn(), register: vi.fn(), logout: vi.fn(), refreshUser: vi.fn(),
    } as never);
}

const daily = [{ date: "2026-01-01", new_users: 1, new_listings: 0, views: 7, revenue: 19 }, { date: "2026-01-02", new_users: 0, new_listings: 2, views: 3, revenue: 0 }];

const stats: analytics.PlatformStats = {
    period: { from: "2026-01-01", to: "2026-01-02", days: 2 },
    metric: { views: "view events", unique_visitors: false, currency: "USD" },
    users: { total: 1234, customers: 1000, owners: 230, admins: 4, suspended: 7, new_in_period: 1 },
    listings: { total: 500, verified: 100, featured_now: 9, new_in_period: 2, by_status: { draft: 1, pending: 12, approved: 480, rejected: 3, archived: 4 } },
    reports: { total: 20, open: 6, new_in_period: 0, by_status: { pending: 4, reviewing: 2, resolved: 10, dismissed: 4 } },
    subscriptions: { active: 31, started_in_period: 1, by_plan: [{ code: "premium", name: "Premium", price: 19, is_active: true, active: 31 }] },
    payments: { paid_in_period: 1, revenue_in_period: 19, revenue_all_time: 700, pending: 0, failed_in_period: 0, refunded: 0 },
    views: { in_period: 10, all_time: 5000 },
    daily,
};

const page = (ui: React.ReactElement, path = "/") => render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);

describe("admin dashboard", () => {
    it("shows a loading state, then the platform numbers", async () => {
        signIn("admin");
        vi.mocked(analytics.getPlatformStats).mockResolvedValue(stats);
        vi.mocked(admin.listProperties).mockResolvedValue({ success: true, data: [], meta: { page: 1, limit: 4, total: 0 } });
        page(<AdminDashboard />);

        expect((screen.getByRole("status")).textContent).toMatch(/loading/i);
        await waitFor(() => expect((screen.getByLabelText("Manage users")).textContent).toContain("1,234"));
        expect((screen.getByLabelText("Manage users")).textContent).toContain("7 suspended");
        expect((screen.getByLabelText("Pending reviews")).textContent).toContain("12");
        expect((screen.getByLabelText("Open reports")).textContent).toContain("6");
        expect((screen.getByLabelText("Subscriptions")).textContent).toContain("31");
        expect((screen.getByLabelText("Statistics")).textContent).toContain("10");
        expect(screen.getByText("No listings waiting for review")).toBeTruthy();
    });

    it("shows an error message instead of numbers when the request fails", async () => {
        signIn("admin");
        vi.mocked(analytics.getPlatformStats).mockRejectedValue(new Error("Server exploded"));
        vi.mocked(admin.listProperties).mockResolvedValue({ success: true, data: [], meta: { page: 1, limit: 4, total: 0 } });
        page(<AdminDashboard />);
        expect((await screen.findByRole("alert")).textContent).toMatch(/something went wrong|server exploded|couldn/i);
        expect((screen.getByLabelText("Manage users")).textContent).toContain("—");
    });
});

describe("platform statistics page", () => {
    it("loads the last 30 days, then a custom range", async () => {
        signIn("admin");
        vi.mocked(analytics.getPlatformStats).mockResolvedValue(stats);
        page(<PlatformAnalytics />);

        expect(await screen.findByText(/New users, 2 days/)).toBeTruthy();
        expect(screen.getByText("Listings now")).toBeTruthy();
        expect(screen.getByText(/not unique visitors/i)).toBeTruthy();
        const first = vi.mocked(analytics.getPlatformStats).mock.calls[0];
        expect(first[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);

        fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-01-01" } });
        fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-01-02" } });
        fireEvent.click(screen.getByRole("button", { name: "Apply" }));
        await waitFor(() => expect(analytics.getPlatformStats).toHaveBeenLastCalledWith("2026-01-01", "2026-01-02"));
    });

    it("does not send a range that starts after it ends", async () => {
        signIn("admin");
        vi.mocked(analytics.getPlatformStats).mockResolvedValue(stats);
        page(<PlatformAnalytics />);
        await screen.findByText(/New users, 2 days/);
        fireEvent.change(screen.getByLabelText("From"), { target: { value: "2030-01-01" } });
        fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-01-01" } });
        expect((screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByRole("alert")).textContent).toMatch(/not after/i);
    });
});

describe("admin payments tab", () => {
    it("lists payments with the payer and filters by status", async () => {
        signIn("admin");
        vi.mocked(payments.listAllPayments).mockResolvedValue({
            total: 1, totalPages: 1,
            rows: [{ id: 1, amount: 19, currency: "USD", status: "paid", paid_at: "2026-01-02T00:00:00Z", created_at: "2026-01-02T00:00:00Z", reference: "pi_123", plan_code: "premium", plan_name: "Premium", owner_id: 5, owner_name: "Olivia Owner", owner_email: "olivia@test.local" }],
        });
        page(<Subscriptions admin />);
        fireEvent.click(await screen.findByRole("button", { name: "Payments" }));
        expect(await screen.findByText("Olivia Owner")).toBeTruthy();
        expect(screen.getByText("pi_123")).toBeTruthy();

        fireEvent.change(screen.getByLabelText("Status"), { target: { value: "failed" } });
        await waitFor(() => expect(payments.listAllPayments).toHaveBeenLastCalledWith(1, "failed"));
    });
});

describe("access checks", () => {
    const routes = (
        <Routes>
            <Route path="/" element={<p>Home</p>} />
            <Route path="/login" element={<p>Login page</p>} />
            <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
                <Route path="/admin" element={<p>Admin area</p>} />
            </Route>
        </Routes>
    );

    it.each([
        ["a visitor", null, "Login page"],
        ["a customer", "customer", "Home"],
        ["an owner", "owner", "Home"],
        ["an admin", "admin", "Admin area"],
    ] as const)("sends %s to the right place", (_name, role, expected) => {
        signIn(role);
        page(routes, "/admin");
        expect(screen.getByText(expected)).toBeTruthy();
    });
});

describe("plan cards", () => {
    const free = { id: 1, code: "free", name: "Free", nameAr: "Free", description: "", priceUsd: 0, durationDays: 30, listingLimit: 3, featuredLimit: 0, isActive: true };

    it("never offers to buy the free plan", () => {
        const choose = vi.fn();
        render(<SubscriptionCard plan={free} current={false} onChoose={choose} />);
        fireEvent.click(screen.getByRole("button", { name: "Included without payment" }));
        expect(choose).not.toHaveBeenCalled();
        expect(screen.queryByRole("button", { name: "Choose Free" })).toBeNull();
    });

    it("offers paid plans", () => {
        const choose = vi.fn();
        render(<SubscriptionCard plan={{ ...free, code: "premium", name: "Premium", priceUsd: 19 }} current={false} onChoose={choose} />);
        fireEvent.click(screen.getByRole("button", { name: "Choose Premium" }));
        expect(choose).toHaveBeenCalledOnce();
    });
});
