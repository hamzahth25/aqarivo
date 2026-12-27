// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "i18next";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/context/useAuth", () => ({ useAuth: vi.fn() }));
vi.mock("../src/services/community-service", async (original) => ({
    ...(await original<object>()),
    getAppointments: vi.fn(),
}));

import { SaveButtons } from "../src/SaveButtons";
import { useAuth } from "../src/context/useAuth";
import Viewings from "../src/pages/account/Viewings";
import { getAppointments } from "../src/services/community-service";

const signInAs = (role: string | null) =>
    vi.mocked(useAuth).mockReturnValue({ user: role ? { id: 1, role, full_name: "Test" } : null } as never);

afterEach(async () => {
    cleanup();
    await i18n.changeLanguage("en");
});

describe("save and compare buttons", () => {
    const show = (ids: number[]) => render(
        <MemoryRouter>
            <Routes>
                <Route path="/" element={ids.map((id) => <SaveButtons key={id} id={id} />)} />
                <Route path="/login" element={<p>Login page</p>} />
            </Routes>
        </MemoryRouter>,
    );

    it("compares three properties at most", () => {
        signInAs("customer");
        show([1, 2, 3, 4]);
        for (let i = 0; i < 3; i++) fireEvent.click(screen.getAllByRole("button", { name: "Compare" })[0]);
        expect((screen.getByRole("button", { name: "Compare" }) as HTMLButtonElement).disabled).toBe(true);

        fireEvent.click(screen.getAllByRole("button", { name: "Comparing" })[0]);
        expect((screen.getAllByRole("button", { name: "Compare" })[0] as HTMLButtonElement).disabled).toBe(false);
    });

    it("sends a visitor to sign in before saving, and hides saving from owners", () => {
        signInAs(null);
        show([1]);
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(screen.getByText("Login page")).toBeTruthy();

        cleanup();
        signInAs("owner");
        show([1]);
        expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    });
});

describe("viewings", () => {
    const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
    const viewing = (id: number, status: string, start: number) => ({
        id, status, property_id: 1, title: "Villa", city_name_en: "Dubai", city_name_ar: "دبي",
        starts_at: hours(start), ends_at: hours(start + 0.5), note: null, other_name: "Someone",
    });
    const buttons = async (role: string, item: object) => {
        signInAs(role);
        vi.mocked(getAppointments).mockResolvedValue([item] as never);
        const { container } = render(<MemoryRouter><Viewings /></MemoryRouter>);
        await screen.findByText("Villa");
        return [...container.querySelectorAll("main li button")].map((button) => button.textContent);
    };

    it.each([
        ["owner", viewing(1, "pending", 5), ["Confirm", "Decline"]],
        ["owner", viewing(1, "pending", -5), ["Decline"]],
        ["owner", viewing(1, "confirmed", -5), ["Mark completed"]],
        ["customer", viewing(1, "pending", 5), ["Cancel viewing"]],
        ["customer", viewing(1, "completed", -5), []],
    ])("shows a %s only the possible actions (%#)", async (role, item, expected) => {
        expect(await buttons(role, item)).toEqual(expected);
    });

    it("is shown in Arabic, including texts of the shared components", async () => {
        await buttons("owner", viewing(1, "confirmed", 5));
        await i18n.changeLanguage("ar");
        await waitFor(() => expect(screen.getByRole("heading", { name: "المعاينات" })).toBeTruthy());
        expect(screen.getByText("مؤكد")).toBeTruthy();
    });
});

describe("first page load", () => {
    it("does not wait for styles from another website", () => {
        const html = readFileSync(resolve(process.cwd(), "index.html"), "utf-8");
        expect(html).not.toMatch(/<link[^>]*rel="stylesheet"/);
    });
});

describe("marketplace theme", () => {
    it("keeps light-dark() colours on .market, where color-scheme is set", () => {
        // On :root they work in development, but the production build loses them
        const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf-8");
        const roots = css.match(/^:root[^{]*\{[^}]*\}/gm) ?? [];
        expect(roots.join("")).not.toContain("light-dark(");
        expect(css).toMatch(/\.market \{[^}]*light-dark\([^}]*color-scheme:/);
    });
});
