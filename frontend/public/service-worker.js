/*
 * AQARIVO service worker (AQR-65).
 * Privacy rule: only the fixed public files below are ever stored. API answers, uploads and pages of a
 * signed-in user are never written to a cache, so nothing private stays on a shared device.
 */
const CACHE = "aqarivo-offline-v2"; // change the version when any file below changes
const OFFLINE_URL = "/offline.html";
const PUBLIC_FILES = [OFFLINE_URL, "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PUBLIC_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

    // Opening a page: always the network, and the offline page if there is none. The answer is not stored.
    if (request.mode === "navigate") {
        event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
        return;
    }
    if (PUBLIC_FILES.includes(url.pathname)) {
        event.respondWith(fetch(request).catch(() => caches.match(url.pathname)));
    }
});
