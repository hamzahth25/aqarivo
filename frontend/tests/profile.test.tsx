// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/context/useAuth", () => ({
    useAuth: vi.fn(),
}));

vi.mock("../src/services/profile-service", () => ({
    avatarUrl: (value: string | null | undefined) => value ?? null,
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
    uploadAvatar: vi.fn(),
}));

vi.mock("../src/services/api", () => ({
    errorMessage: (error: unknown) => {
        if (error instanceof Error && error.message) return error.message;
        return "Something went wrong.";
    },
}));

import Profile from "../src/pages/Profile";
import { useAuth } from "../src/context/useAuth";
import * as profileService from "../src/services/profile-service";

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, resolve, reject };
}

function mockAuth(overrides: {
    role?: "customer" | "owner" | "admin";
    refreshUser?: () => Promise<void>;
} = {}) {
    vi.mocked(useAuth).mockReturnValue({
        user: {
            id: 12,
            full_name: "Test Customer",
            email: "customer@test.local",
            phone: "+970599000000",
            avatar_url: "/uploads/avatars/test.png",
            business_name: overrides.role === "owner" ? "Test Realty" : null,
            role: overrides.role ?? "customer",
            status: "active",
        },
        loading: false,
        isAuthenticated: true,
        login: vi.fn(),
        register: vi.fn(),
        logout: vi.fn(),
        refreshUser: overrides.refreshUser ?? vi.fn().mockResolvedValue(undefined),
    });
}

function renderProfile() {
    return render(
        <MemoryRouter>
            <Profile />
        </MemoryRouter>,
    );
}

describe("Profile Management", () => {
    it("loads and displays the current user's profile", () => {
        mockAuth({ role: "owner" });
        renderProfile();

        expect((screen.getByLabelText("Full name") as HTMLInputElement).value).toBe("Test Customer");
        expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("customer@test.local");
        expect((screen.getByLabelText("Phone") as HTMLInputElement).value).toBe("+970599000000");
        expect((screen.getByLabelText("Business name") as HTMLInputElement).value).toBe("Test Realty");
        expect(screen.getByAltText("Profile avatar").getAttribute("src")).toBe("/uploads/avatars/test.png");
    });

    it("edits and successfully saves profile fields", async () => {
        mockAuth();
        vi.mocked(profileService.updateProfile).mockResolvedValue({
            id: 12,
            full_name: "Updated Customer",
            email: "updated@test.local",
            phone: "+970599111111",
            avatar_url: "/uploads/avatars/test.png",
            business_name: null,
            role: "customer",
            status: "active",
        });

        renderProfile();
        fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "  Updated Customer  " } });
        fireEvent.change(screen.getByLabelText("Email"), { target: { value: "  updated@test.local  " } });
        fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "+970599111111" } });
        fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

        await waitFor(() => {
            expect(profileService.updateProfile).toHaveBeenCalledWith({
                full_name: "Updated Customer",
                email: "updated@test.local",
                phone: "+970599111111",
                business_name: null,
            });
        });
        expect(screen.getByRole("status").textContent).toContain("Profile updated successfully.");
    });

    it("shows profile validation errors before calling the API", () => {
        mockAuth();
        renderProfile();

        fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "A" } });
        fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

        expect(screen.getByRole("alert").textContent).toContain("Full name");
        expect(profileService.updateProfile).not.toHaveBeenCalled();
    });

    it("shows profile API errors", async () => {
        mockAuth();
        vi.mocked(profileService.updateProfile).mockRejectedValue(
            new Error("This email is already in use")
        );
        renderProfile();

        fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

        expect((await screen.findByRole("alert")).textContent).toContain("This email is already in use");
    });

    it("shows submitting state while profile data is saved", async () => {
        mockAuth();
        const request = deferred<Awaited<ReturnType<typeof profileService.updateProfile>>>();
        vi.mocked(profileService.updateProfile).mockReturnValue(request.promise);
        renderProfile();

        fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
        const savingButtons = screen.getAllByRole("button", { name: "Saving..." }) as HTMLButtonElement[];
        expect(savingButtons.length).toBeGreaterThanOrEqual(1);
        expect(savingButtons.every((button) => button.disabled)).toBe(true);

        request.resolve({
            id: 12,
            full_name: "Test Customer",
            email: "customer@test.local",
            phone: "+970599000000",
            avatar_url: "/uploads/avatars/test.png",
            business_name: null,
            role: "customer",
            status: "active",
        });
        await waitFor(() => {
            expect((screen.getByRole("button", { name: "Save profile" }) as HTMLButtonElement).disabled).toBe(false);
        });
    });

    it("uploads a valid avatar and shows success", async () => {
        mockAuth();
        vi.mocked(profileService.uploadAvatar).mockResolvedValue({
            id: 12,
            full_name: "Test Customer",
            email: "customer@test.local",
            phone: "+970599000000",
            avatar_url: "/uploads/avatars/new.png",
            business_name: null,
            role: "customer",
            status: "active",
        });
        renderProfile();

        const file = new File(["avatar"], "avatar.png", { type: "image/png" });
        fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
            target: { files: [file] },
        });

        await waitFor(() => {
            expect(profileService.uploadAvatar).toHaveBeenCalledWith(file);
        });
        expect(screen.getByRole("status").textContent).toContain("Avatar updated successfully.");
    });

    it("shows uploading state and avatar upload failure", async () => {
        mockAuth();
        const request = deferred<Awaited<ReturnType<typeof profileService.uploadAvatar>>>();
        vi.mocked(profileService.uploadAvatar).mockReturnValue(request.promise);
        renderProfile();

        const input = document.querySelector('input[type="file"]') as HTMLInputElement;
        const file = new File(["avatar"], "avatar.png", { type: "image/png" });
        fireEvent.change(input, { target: { files: [file] } });
        expect(screen.getByText("Uploading...")).toBeTruthy();

        request.reject(new Error("Only JPEG, PNG and WebP images are allowed"));
        expect((await screen.findByRole("alert")).textContent).toContain(
            "Only JPEG, PNG and WebP images are allowed"
        );
        expect(screen.getByText("Choose image")).toBeTruthy();
    });

    it("changes password successfully", async () => {
        mockAuth();
        vi.mocked(profileService.changePassword).mockResolvedValue();
        renderProfile();

        fireEvent.change(screen.getByLabelText("Current password"), {
            target: { value: "OldPassword123!" },
        });
        fireEvent.change(screen.getByLabelText("New password"), {
            target: { value: "NewPassword123!" },
        });
        fireEvent.change(screen.getByLabelText("Confirm password"), {
            target: { value: "NewPassword123!" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Change password" }));

        await waitFor(() => {
            expect(profileService.changePassword).toHaveBeenCalledWith({
                current_password: "OldPassword123!",
                new_password: "NewPassword123!",
                confirm_password: "NewPassword123!",
            });
        });
        expect(screen.getByRole("status").textContent).toContain("Password changed successfully.");
    });

    it("shows password validation mismatch", () => {
        mockAuth();
        renderProfile();

        fireEvent.change(screen.getByLabelText("Current password"), {
            target: { value: "OldPassword123!" },
        });
        fireEvent.change(screen.getByLabelText("New password"), {
            target: { value: "NewPassword123!" },
        });
        fireEvent.change(screen.getByLabelText("Confirm password"), {
            target: { value: "DifferentPassword123!" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Change password" }));

        expect(screen.getByRole("alert").textContent).toContain("Passwords do not match.");
        expect(profileService.changePassword).not.toHaveBeenCalled();
    });

    it("shows incorrect current password API error", async () => {
        mockAuth();
        vi.mocked(profileService.changePassword).mockRejectedValue(
            new Error("Current password is incorrect")
        );
        renderProfile();

        fireEvent.change(screen.getByLabelText("Current password"), {
            target: { value: "WrongPassword123!" },
        });
        fireEvent.change(screen.getByLabelText("New password"), {
            target: { value: "NewPassword123!" },
        });
        fireEvent.change(screen.getByLabelText("Confirm password"), {
            target: { value: "NewPassword123!" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Change password" }));

        expect((await screen.findByRole("alert")).textContent).toContain(
            "Current password is incorrect"
        );
    });
});
