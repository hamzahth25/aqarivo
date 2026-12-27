// @vitest-environment jsdom

import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/services/auth-service", () => ({
    getCurrentUser: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    register: vi.fn(),
}));

import { AuthProvider } from "../src/context/AuthContext";
import { useAuth } from "../src/context/useAuth";
import ProtectedRoute from "../src/routes/ProtectedRoute";
import { AuthContext } from "../src/context/auth-context";
import Register from "../src/pages/Register";
import * as authService from "../src/services/auth-service";

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

function AuthState({ children }: { children: ReactNode }) {
    const auth = useAuth();
    return (
        <div>
            <span data-testid="loading">{String(auth.loading)}</span>
            <span data-testid="authenticated">{String(auth.isAuthenticated)}</span>
            <span data-testid="role">{auth.user?.role ?? "none"}</span>
            {children}
        </div>
    );
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, resolve, reject };
}

describe("authentication integration", () => {
    it("restores an active session on startup", async () => {
        vi.mocked(authService.getCurrentUser).mockResolvedValue({
            id: 1,
            full_name: "Admin User",
            email: "admin@test.local",
            role: "admin",
            status: "active",
        });

        render(
            <MemoryRouter>
                <AuthProvider>
                    <AuthState>{null}</AuthState>
                </AuthProvider>
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByTestId("loading").textContent).toBe("false"));
        expect(screen.getByTestId("authenticated").textContent).toBe("true");
        expect(screen.getByTestId("role").textContent).toBe("admin");
        expect(authService.getCurrentUser).toHaveBeenCalledTimes(1);
    });

    it("clears stale authentication after a failed login", async () => {
        vi.mocked(authService.getCurrentUser).mockResolvedValue({
            id: 1,
            full_name: "Old User",
            email: "old@test.local",
            role: "customer",
            status: "active",
        });
        vi.mocked(authService.login).mockRejectedValue(new Error("Invalid email or password"));

        function LoginProbe() {
            const auth = useAuth();
            return (
                <button onClick={() => void auth.login("bad@test.local", "WrongPassword1!").catch(() => undefined)}>
                    Attempt login
                </button>
            );
        }

        render(
            <MemoryRouter>
                <AuthProvider>
                    <AuthState><LoginProbe /></AuthState>
                </AuthProvider>
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByTestId("authenticated").textContent).toBe("true"));
        fireEvent.click(screen.getByText("Attempt login"));
        await waitFor(() => expect(screen.getByTestId("authenticated").textContent).toBe("false"));
    });

    it("updates authentication state after successful login", async () => {
        vi.mocked(authService.getCurrentUser).mockRejectedValue(new Error("Unauthorized"));
        vi.mocked(authService.login).mockResolvedValue({
            id: 4,
            full_name: "Customer User",
            email: "customer@test.local",
            role: "customer",
        });

        function LoginProbe() {
            const auth = useAuth();
            return (
                <button onClick={() => void auth.login("customer@test.local", "ValidPassword123!")}>
                    Login
                </button>
            );
        }

        render(
            <MemoryRouter>
                <AuthProvider>
                    <AuthState><LoginProbe /></AuthState>
                </AuthProvider>
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByTestId("loading").textContent).toBe("false"));
        fireEvent.click(screen.getByText("Login"));
        await waitFor(() => expect(screen.getByTestId("authenticated").textContent).toBe("true"));
        expect(screen.getByTestId("role").textContent).toBe("customer");
    });

    it("clears local authentication after logout", async () => {
        vi.mocked(authService.getCurrentUser).mockResolvedValue({
            id: 2,
            full_name: "Owner User",
            email: "owner@test.local",
            role: "owner",
            status: "active",
        });
        vi.mocked(authService.logout).mockResolvedValue();

        function LogoutProbe() {
            const auth = useAuth();
            return <button onClick={() => void auth.logout()}>Logout</button>;
        }

        render(
            <MemoryRouter>
                <AuthProvider>
                    <AuthState><LogoutProbe /></AuthState>
                </AuthProvider>
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByTestId("authenticated").textContent).toBe("true"));
        fireEvent.click(screen.getByText("Logout"));
        await waitFor(() => expect(screen.getByTestId("authenticated").textContent).toBe("false"));
        expect(authService.logout).toHaveBeenCalledTimes(1);
    });

    it("finishes session restoration while login is already in progress", async () => {
        const restoration = deferred<Awaited<ReturnType<typeof authService.getCurrentUser>>>();
        const login = deferred<Awaited<ReturnType<typeof authService.login>>>();
        vi.mocked(authService.getCurrentUser).mockReturnValue(restoration.promise);
        vi.mocked(authService.login).mockReturnValue(login.promise);

        function OverlapProbe() {
            const auth = useAuth();
            return (
                <button onClick={() => void auth.login("customer@test.local", "ValidPassword123!")}>
                    Login
                </button>
            );
        }

        render(
            <MemoryRouter>
                <AuthProvider>
                    <AuthState><OverlapProbe /></AuthState>
                </AuthProvider>
            </MemoryRouter>,
        );

        fireEvent.click(screen.getByText("Login"));
        restoration.resolve({
            id: 1,
            full_name: "Restored User",
            email: "restored@test.local",
            role: "admin",
            status: "active",
        });

        await waitFor(() => expect(screen.getByTestId("loading").textContent).toBe("false"));
        expect(screen.getByTestId("authenticated").textContent).toBe("false");

        login.resolve({
            id: 2,
            full_name: "Login User",
            email: "customer@test.local",
            role: "customer",
        });

        await waitFor(() => expect(screen.getByTestId("role").textContent).toBe("customer"));
    });

    it("prevents an older registration result from overwriting a newer login", async () => {
        vi.mocked(authService.getCurrentUser).mockRejectedValue(new Error("Unauthorized"));
        const registration = deferred<Awaited<ReturnType<typeof authService.register>>>();
        vi.mocked(authService.register).mockReturnValue(registration.promise);
        vi.mocked(authService.login).mockResolvedValue({
            id: 5,
            full_name: "New Login",
            email: "new@test.local",
            role: "owner",
        });

        function OverlapProbe() {
            const auth = useAuth();
            return (
                <div>
                    <button onClick={() => void auth.register({
                        full_name: "Registered User",
                        email: "registered@test.local",
                        password: "ValidPassword123!",
                        role: "customer",
                    })}>Register</button>
                    <button onClick={() => void auth.login("new@test.local", "ValidPassword123!")}>Login</button>
                </div>
            );
        }

        render(
            <MemoryRouter>
                <AuthProvider>
                    <AuthState><OverlapProbe /></AuthState>
                </AuthProvider>
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByTestId("loading").textContent).toBe("false"));
        fireEvent.click(screen.getByText("Register"));
        fireEvent.click(screen.getByText("Login"));
        await waitFor(() => expect(screen.getByTestId("role").textContent).toBe("owner"));

        registration.resolve({
            id: 6,
            full_name: "Registered User",
            email: "registered@test.local",
            role: "customer",
            status: "active",
        });

        await waitFor(() => expect(screen.getByTestId("role").textContent).toBe("owner"));
    });

    it("does not authenticate a suspended or invalid restored user", async () => {
        vi.mocked(authService.getCurrentUser).mockResolvedValue({
            id: 7,
            full_name: "Suspended User",
            email: "suspended@test.local",
            role: "customer",
            status: "suspended",
        });

        render(
            <MemoryRouter>
                <AuthProvider>
                    <AuthState>{null}</AuthState>
                </AuthProvider>
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByTestId("loading").textContent).toBe("false"));
        expect(screen.getByTestId("authenticated").textContent).toBe("false");
        expect(screen.getByTestId("role").textContent).toBe("none");
    });

    it("finishes loading and clears authentication when logout overlaps restoration", async () => {
        const restoration = deferred<Awaited<ReturnType<typeof authService.getCurrentUser>>>();
        vi.mocked(authService.getCurrentUser).mockReturnValue(restoration.promise);
        vi.mocked(authService.logout).mockResolvedValue();

        function LogoutProbe() {
            const auth = useAuth();
            return <button onClick={() => void auth.logout()}>Logout</button>;
        }

        render(
            <MemoryRouter>
                <AuthProvider>
                    <AuthState><LogoutProbe /></AuthState>
                </AuthProvider>
            </MemoryRouter>,
        );

        fireEvent.click(screen.getByText("Logout"));
        restoration.resolve({
            id: 8,
            full_name: "Restored User",
            email: "restored@test.local",
            role: "admin",
            status: "active",
        });

        await waitFor(() => expect(screen.getByTestId("loading").textContent).toBe("false"));
        expect(screen.getByTestId("authenticated").textContent).toBe("false");
    });

    it("rejects invalid registration input before calling the API", () => {
        vi.mocked(authService.getCurrentUser).mockRejectedValue(new Error("Unauthorized"));

        render(
            <MemoryRouter>
                <AuthProvider>
                    <Register />
                </AuthProvider>
            </MemoryRouter>,
        );

        fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "A" } });
        fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "valid@test.local" } });
        fireEvent.change(screen.getByLabelText("Password"), { target: { value: "short" } });
        fireEvent.click(screen.getByRole("button", { name: /Create account/ }));

        expect(screen.getByRole("alert").textContent).toContain("Full name");
        expect(authService.register).not.toHaveBeenCalled();
    });

    it("submits successful customer registration without authenticating the user", async () => {
        vi.mocked(authService.getCurrentUser).mockRejectedValue(new Error("Unauthorized"));
        vi.mocked(authService.register).mockResolvedValue({
            id: 9,
            full_name: "New Customer",
            email: "customer-success@test.local",
            role: "customer",
        });

        render(
            <MemoryRouter initialEntries={["/register"]}>
                <AuthProvider>
                    <Routes>
                        <Route path="/register" element={<Register />} />
                        <Route path="/login" element={<h1>Login page</h1>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>,
        );

        await waitFor(() => expect(authService.getCurrentUser).toHaveBeenCalledTimes(1));

        fireEvent.change(screen.getByLabelText("Full name"), {
            target: { value: "  New Customer  " },
        });
        fireEvent.change(screen.getByLabelText("Email address"), {
            target: { value: "  customer-success@test.local  " },
        });
        fireEvent.change(screen.getByLabelText("Password"), {
            target: { value: "ValidPassword123!" },
        });
        fireEvent.change(screen.getByLabelText("Account type"), {
            target: { value: "customer" },
        });
        fireEvent.click(screen.getByRole("button", { name: /Create account/ }));

        await waitFor(() => expect(screen.getByText("Login page")).toBeTruthy());
        expect(authService.register).toHaveBeenCalledWith({
            full_name: "New Customer",
            email: "customer-success@test.local",
            password: "ValidPassword123!",
            role: "customer",
        });
    });

    it.each([
        ["missing", null],
        ["suspended", {
            id: 10,
            full_name: "Suspended User",
            email: "suspended@test.local",
            role: "customer" as const,
            status: "suspended" as const,
        }],
        ["invalid role", {
            id: 11,
            full_name: "Invalid User",
            email: "invalid@test.local",
            role: "unknown" as never,
            status: "active" as const,
        }],
    ])("denies ProtectedRoute access for a %s user", async (_label, user) => {
        render(
            <MemoryRouter initialEntries={["/admin"]}>
                <AuthContext.Provider value={{
                    user,
                    loading: false,
                    isAuthenticated: user?.status === "active"
                        && ["customer", "owner", "admin"].includes(user.role),
                    login: vi.fn(),
                    register: vi.fn(),
                    logout: vi.fn(),
                    refreshUser: vi.fn(),
                }}>
                    <Routes>
                        <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
                            <Route path="/admin" element={<h1>Admin content</h1>} />
                        </Route>
                        <Route path="/login" element={<h1>Login page</h1>} />
                        <Route path="/" element={<h1>Fallback page</h1>} />
                    </Routes>
                </AuthContext.Provider>
            </MemoryRouter>,
        );

        expect(await screen.findByText("Login page")).toBeTruthy();
        expect(screen.queryByText("Admin content")).toBeNull();
    });

    it("redirects unauthenticated protected routes to login", async () => {
        vi.mocked(authService.getCurrentUser).mockRejectedValue(new Error("Unauthorized"));

        render(
            <MemoryRouter initialEntries={["/admin"]}>
                <AuthProvider>
                    <Routes>
                        <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
                            <Route path="/admin" element={<h1>Admin content</h1>} />
                        </Route>
                        <Route path="/login" element={<h1>Login page</h1>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>,
        );

        expect(await screen.findByText("Login page")).toBeTruthy();
        expect(screen.queryByText("Admin content")).toBeNull();
    });

    it("blocks owner access to an admin-only route", async () => {
        vi.mocked(authService.getCurrentUser).mockResolvedValue({
            id: 3,
            full_name: "Owner User",
            email: "owner@test.local",
            role: "owner",
            status: "active",
        });

        render(
            <MemoryRouter initialEntries={["/admin"]}>
                <AuthProvider>
                    <Routes>
                        <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
                            <Route path="/admin" element={<h1>Admin content</h1>} />
                        </Route>
                        <Route path="/" element={<h1>Owner safe route</h1>} />
                    </Routes>
                </AuthProvider>
            </MemoryRouter>,
        );

        expect(await screen.findByText("Owner safe route")).toBeTruthy();
        expect(screen.queryByText("Admin content")).toBeNull();
    });
});
