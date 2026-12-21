import axios from "axios";
import { useCallback, useEffect, useState } from "react";

/** Shared HTTP client. Sends cookies so it works with cookie-based sessions. */
export const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:5000/api/v1",
    withCredentials: true,
});

export interface ApiResponse<T> {
    success: true;
    data: T;
    meta?: { page: number; limit: number; total: number };
}

export function errorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) return "Please sign in to continue.";
        return error.response?.data?.message ?? "Cannot reach the server. Is the API running?";
    }
    return "Something went wrong.";
}

/** Loading / error / data state for one request. `key` must change when the query changes. */
export function useRequest<T>(request: () => Promise<T>, key: string) {
    const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
    const [version, setVersion] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setState((previous) => ({ ...previous, loading: true, error: undefined }));
        request().then(
            (data) => !cancelled && setState({ data, loading: false }),
            (error) => !cancelled && setState({ error: errorMessage(error), loading: false }),
        );
        return () => {
            cancelled = true;
        };
        // `request` is recreated on every render; `key` describes what it asks for.
    }, [key, version]);

    return { ...state, reload: useCallback(() => setVersion((v) => v + 1), []) };
}
