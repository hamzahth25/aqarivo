import { createContext, useContext } from "react";
import type { Unread } from "../services/community-service";

export type LiveEvent = "message" | "appointment" | "notification";

export interface MemberContextValue {
    unread: Unread;
    reloadUnread: () => void;
    favorites: ReadonlySet<number>;
    toggleFavorite: (id: number) => Promise<void>;
    /** Goes up each time the server reports a change. Use it in a request key to load again. */
    live: Record<LiveEvent, number>;
}

/** The default is a visitor without an account. */
export const MemberContext = createContext<MemberContextValue>({
    unread: { notifications: 0, messages: 0 },
    reloadUnread: () => undefined,
    favorites: new Set(),
    toggleFavorite: async () => undefined,
    live: { message: 0, appointment: 0, notification: 0 },
});

export const useMember = () => useContext(MemberContext);
