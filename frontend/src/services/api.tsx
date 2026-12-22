
const API_BASE_URL = "http://localhost:5000/api/v1";

// Read the CSRF token from the browser cookie
const getCsrfToken = (): string | null => {
    const cookie = document.cookie
        .split("; ")
        .find((item) => item.startsWith("csrfToken="));

    return cookie ? decodeURIComponent(cookie.split("=").slice(1).join("=")) : null;
};

// Common function to send requests to the backend
export const api = async (
    endpoint: string,
    options: RequestInit = {}
) => {
    const method = (options.method || "GET").toUpperCase();

    const headers = new Headers(options.headers);

    headers.set("Content-Type", "application/json");

    // Add CSRF protection to requests that modify data
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const csrfToken = getCsrfToken();

        if (csrfToken) {
            headers.set("X-CSRF-Token", csrfToken);
        }
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        method,
        headers,
        credentials: "include",
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong");
    }

    return data;
};
