import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../services/api";

/** Loading / error / data state for one request. `key` must change when the query changes. */
export function useRequest<T>(request: () => Promise<T>, key: string) {
    const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
    const [version, setVersion] = useState(0);
    const requestRef = useRef(request);

    useEffect(() => {
        requestRef.current = request;
    }, [request]);

    useEffect(() => {
        let cancelled = false;
        queueMicrotask(() => {
            if (!cancelled) setState((previous) => ({ ...previous, loading: true, error: undefined }));
        });
        requestRef.current().then(
            (data) => !cancelled && setState({ data, loading: false }),
            (error) => !cancelled && setState({ error: errorMessage(error), loading: false }),
        );
        return () => {
            cancelled = true;
        };
    }, [key, version]);

    return { ...state, reload: useCallback(() => setVersion((v) => v + 1), []) };
}
