/** Data every page needs about the signed-in user: unread counters, favorites and live updates. */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { io } from "socket.io-client";

import { addFavorite, getFavoriteIds, getUnread, removeFavorite, type Unread } from "../services/community-service";
import { MemberContext, type LiveEvent } from "./member-context";
import { useAuth } from "./useAuth";

const NOTHING_UNREAD: Unread = { notifications: 0, messages: 0 };
const EVENTS: LiveEvent[] = ["message", "appointment", "notification"];

// The API address without its path. Empty means the website's own address.
const SERVER = (import.meta.env.VITE_API_URL ?? "").replace(/\/api\/v1\/?$/, "");

export function MemberProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth();
    const userId = user?.id;
    const isCustomer = user?.role === "customer";

    const [unread, setUnread] = useState(NOTHING_UNREAD);
    const [favorites, setFavorites] = useState<ReadonlySet<number>>(new Set());
    const [live, setLive] = useState({ message: 0, appointment: 0, notification: 0 });

    // A failed counter must not disturb the page
    const reloadUnread = useCallback(() => {
        getUnread().then(setUnread).catch(() => undefined);
    }, []);

    useEffect(() => {
        if (!userId) return;

        const socket = io(SERVER, { withCredentials: true, transports: ["websocket"] });
        // Also runs after a lost connection, to catch up on missed changes
        socket.on("connect", () => {
            setLive((n) => ({ message: n.message + 1, appointment: n.appointment + 1, notification: n.notification + 1 }));
            reloadUnread();
        });
        for (const event of EVENTS) {
            socket.on(event, () => {
                setLive((n) => ({ ...n, [event]: n[event] + 1 }));
                reloadUnread();
            });
        }
        reloadUnread();

        return () => {
            socket.close();
            setUnread(NOTHING_UNREAD);
        };
    }, [userId, reloadUnread]);

    useEffect(() => {
        if (!userId || !isCustomer) return;
        let cancelled = false;
        getFavoriteIds()
            .then((ids) => !cancelled && setFavorites(new Set(ids)))
            .catch(() => undefined);
        return () => {
            cancelled = true;
            setFavorites(new Set());
        };
    }, [userId, isCustomer]);

    const toggleFavorite = useCallback(async (id: number) => {
        const saved = favorites.has(id);
        await (saved ? removeFavorite(id) : addFavorite(id));
        setFavorites((current) => {
            const next = new Set(current);
            if (saved) next.delete(id);
            else next.add(id);
            return next;
        });
    }, [favorites]);

    const value = useMemo(
        () => ({ unread, reloadUnread, favorites, toggleFavorite, live }),
        [unread, reloadUnread, favorites, toggleFavorite, live],
    );
    return <MemberContext.Provider value={value}>{children}</MemberContext.Provider>;
}
