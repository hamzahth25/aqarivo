// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/context/useAuth", () => ({ useAuth: vi.fn() }));

import { ThemeToggle } from "../src/components/layout/DashboardLayout";

const root = (file: string) => resolve(process.cwd(), file);
const read = (file: string) => readFileSync(root(file), "utf-8");

afterEach(() => {
    cleanup();
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    vi.unstubAllGlobals();
});

/** The script in index.html that applies the theme before the page draws. */
function runStartupScript(deviceIsDark: boolean) {
    const script = /<script>([\s\S]*?)<\/script>/.exec(read("index.html"))![1];
    vi.stubGlobal("matchMedia", () => ({ matches: deviceIsDark }));
    window.matchMedia = globalThis.matchMedia;
    new Function(script)();
    return document.documentElement.dataset.theme;
}

describe("theme preference", () => {
    it("follows the device until the user chooses", () => {
        expect(runStartupScript(true)).toBe("dark");
        expect(runStartupScript(false)).toBe("light");
    });

    it("switches, is saved, and wins over the device setting on the next visit", () => {
        document.documentElement.dataset.theme = "light";
        render(<ThemeToggle />);

        fireEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));
        expect(document.documentElement.dataset.theme).toBe("dark");
        expect(localStorage.getItem("theme")).toBe("dark");
        expect(screen.getByRole("button", { name: "Switch to light theme" })).toBeTruthy();

        delete document.documentElement.dataset.theme;
        expect(runStartupScript(false)).toBe("dark");
    });
});

describe("manifest and icons", () => {
    const manifest = JSON.parse(read("public/manifest.webmanifest"));

    it("has what a browser needs to offer installation", () => {
        expect(manifest).toMatchObject({ name: expect.any(String), short_name: "AQARIVO", start_url: "/", display: "standalone" });
        expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
        expect(read("index.html")).toContain('rel="manifest" href="/manifest.webmanifest"');
    });

    it("lists icons that exist at the stated size", () => {
        for (const icon of manifest.icons as { src: string; sizes: string }[]) {
            const png = readFileSync(root(`public${icon.src}`));
            expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
        }
    });
});

/** Runs service-worker.js against a fake browser, recording everything it stores. */
function loadWorker(online: boolean) {
    const listeners: Record<string, (event: any) => void> = {};
    const stored: string[] = [];
    const caches = {
        open: async () => ({ addAll: async (files: string[]) => void stored.push(...files), put: async (r: any) => void stored.push(String(r.url)) }),
        keys: async () => [],
        delete: async () => true,
        match: async (path: string) => `cached ${path}`,
    };
    const self = {
        location: { origin: "http://app.test" },
        addEventListener: (name: string, fn: (event: any) => void) => { listeners[name] = fn; },
        skipWaiting: async () => {},
        clients: { claim: async () => {} },
    };
    const fetch = vi.fn(async () => { if (!online) throw new TypeError("offline"); return "from network"; });
    new Function("self", "caches", "fetch", "URL", read("public/service-worker.js"))(self, caches, fetch, URL);

    async function request(path: string, init: { method?: string; mode?: string; origin?: string } = {}) {
        let response: Promise<unknown> | undefined;
        listeners.fetch({
            request: { url: `${init.origin ?? "http://app.test"}${path}`, method: init.method ?? "GET", mode: init.mode ?? "cors" },
            respondWith: (r: Promise<unknown>) => { response = r; },
        });
        return response === undefined ? "not handled" : await response;
    }
    async function install() {
        let done: Promise<unknown> | undefined;
        listeners.install({ waitUntil: (p: Promise<unknown>) => { done = p; } });
        await done;
    }
    return { request, install, stored };
}

describe("service worker", () => {
    it("shows the offline page when a page cannot be loaded", async () => {
        expect(await loadWorker(false).request("/owner/analytics", { mode: "navigate" })).toBe("cached /offline.html");
        expect(await loadWorker(true).request("/owner/analytics", { mode: "navigate" })).toBe("from network");
        expect(read("public/offline.html")).toContain("You are offline");
    });

    it("never touches API calls, writes or other sites", async () => {
        const worker = loadWorker(true);
        expect(await worker.request("/api/v1/payments")).toBe("not handled");
        expect(await worker.request("/api/v1/auth/me", { mode: "navigate" })).toBe("not handled");
        expect(await worker.request("/subscriptions", { method: "POST" })).toBe("not handled");
        expect(await worker.request("/api/v1/users", { origin: "http://localhost:5000" })).toBe("not handled");
        expect(await worker.request("/uploads/avatars/me.png")).toBe("not handled");
    });

    it("stores only fixed public files, even after pages have been visited", async () => {
        const worker = loadWorker(true);
        await worker.install();
        await worker.request("/admin", { mode: "navigate" });
        await worker.request("/profile", { mode: "navigate" });
        expect(worker.stored).toEqual(["/offline.html", "/manifest.webmanifest", "/icons/icon-192.png"]);
        for (const file of worker.stored) expect(() => readFileSync(root(`public${file}`))).not.toThrow();
    });
});
