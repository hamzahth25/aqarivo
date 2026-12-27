import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";

import { useLocale } from "../../api";
import Button from "../../components/common/Button";
import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { Notice } from "../../components/layout/DashboardLayout";
import { useMember } from "../../context/member-context";
import { useAuth } from "../../context/useAuth";
import { useRequest } from "../../hooks/useRequest";
import { errorMessage } from "../../services/api";
import {
    getConversations, getMessages, markConversationRead, sendMessage, type Conversation, type Message,
} from "../../services/community-service";
import { formatDateTime } from "../../utils/formatDate";

const PAGE = 50;

/** The conversation list, and the open conversation next to it. Phones show one of them at a time. */
export default function Messages() {
    const { t } = useLocale();
    const { user } = useAuth();
    const { live } = useMember();
    const selected = Number(useParams().id) || null;
    const { data, error } = useRequest(getConversations, `conversations-${live.message}`);
    const current = data?.find((item) => item.id === selected);

    return (
        <DashboardLayout role={user?.role ?? "customer"} title={t("Messages", "الرسائل")}>
            {error && <Notice tone="error">{error}</Notice>}
            {!data && !error && <Loading />}
            {data?.length === 0 && (
                <EmptyState title={t("No messages yet", "لا توجد رسائل بعد")}>
                    {t("Conversations start from a property page, when a customer contacts the owner.",
                        "تبدأ المحادثات من صفحة العقار، عندما يراسل العميل المالك.")}
                </EmptyState>
            )}
            {!!data?.length && (
                <div className="grid h-[70vh] min-h-96 overflow-hidden rounded border border-line lg:grid-cols-[18rem_minmax(0,1fr)]">
                    <ul className={`divide-y divide-line overflow-y-auto border-line lg:block lg:border-e ${selected ? "hidden" : ""}`}>
                        {data.map((item) => (
                            <li key={item.id}>
                                <Link to={`/account/messages/${item.id}`} aria-current={item.id === selected ? "page" : undefined}
                                    className="block px-4 py-3 hover:bg-sand aria-[current=page]:bg-sand">
                                    <span className="flex justify-between gap-2 font-semibold">
                                        <span className="truncate" dir="auto">{item.other_name}</span>
                                        {item.unread > 0 && (
                                            <span className="rounded-full bg-gold px-2 text-sm text-navy" aria-label={t(`${item.unread} unread`, `${item.unread} غير مقروءة`)}>{item.unread}</span>
                                        )}
                                    </span>
                                    <span className="block truncate text-sm text-muted" dir="auto">{item.title}</span>
                                    <span className="block truncate text-sm" dir="auto">{item.last_message ?? t("No messages yet", "لا توجد رسائل بعد")}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                    {current ? <Chat key={current.id} conversation={current} /> : (
                        <p className={`place-self-center p-6 text-muted lg:block ${selected ? "" : "hidden"}`}>
                            {selected ? t("This conversation is not available.", "هذه المحادثة غير متاحة.") : t("Choose a conversation", "اختر محادثة")}
                        </p>
                    )}
                </div>
            )}
        </DashboardLayout>
    );
}

function Chat({ conversation }: { conversation: Conversation }) {
    const { ar, t } = useLocale();
    const { user } = useAuth();
    const { live, reloadUnread } = useMember();
    const { id } = conversation;
    const userId = user?.id;
    const [messages, setMessages] = useState<Message[]>();
    const [hasOlder, setHasOlder] = useState(false);
    const [text, setText] = useState("");
    const [error, setError] = useState("");
    const [sending, setSending] = useState(false);
    const list = useRef<HTMLDivElement>(null);

    const load = useCallback(async () => {
        try {
            const latest = await getMessages(id, PAGE);
            // Keep the older messages that were already loaded
            setMessages((known = []) => [...known.filter((item) => latest.length && item.id < latest[0].id), ...latest]);
            setHasOlder((known) => known || latest.length === PAGE);
            if (latest.some((item) => item.sender_id !== userId && !item.read_at)) {
                await markConversationRead(id);
                reloadUnread();
            }
        } catch (e) {
            setError(errorMessage(e));
        }
    }, [id, userId, reloadUnread]);

    useEffect(() => {
        queueMicrotask(() => void load());
    }, [load, live.message]);

    // Show the newest message when one arrives
    const lastId = messages?.at(-1)?.id;
    useEffect(() => {
        if (list.current) list.current.scrollTop = list.current.scrollHeight;
    }, [lastId]);

    async function loadOlder() {
        try {
            const older = await getMessages(id, PAGE, messages?.[0]?.id);
            setMessages((known = []) => [...older, ...known]);
            setHasOlder(older.length === PAGE);
        } catch (e) {
            setError(errorMessage(e));
        }
    }

    async function send(event: FormEvent) {
        event.preventDefault();
        const body = text.trim();
        if (!body || sending) return;
        setError("");
        setSending(true);
        try {
            await sendMessage(id, body);
            setText("");
            await load();
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setSending(false);
        }
    }

    return (
        <section className="flex min-h-0 flex-col" aria-label={conversation.other_name}>
            <div className="border-b border-line px-4 py-3">
                <Link to="/account/messages" className="text-sm underline lg:hidden">{t("All conversations", "كل المحادثات")}</Link>
                <h2 className="font-semibold" dir="auto">{conversation.other_name}</h2>
                <Link to={`/properties/${conversation.property_id}`} className="text-sm text-muted underline" dir="auto">{conversation.title}</Link>
            </div>
            <div ref={list} role="log" tabIndex={0} aria-label={t("Conversation", "المحادثة")} className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
                {!messages && !error && <Loading />}
                {hasOlder && <Button className="self-center" onClick={() => void loadOlder()}>{t("Load earlier messages", "تحميل رسائل أقدم")}</Button>}
                {messages?.map((item) => {
                    const mine = item.sender_id === userId;
                    return (
                        <div key={item.id} className={`max-w-[80%] ${mine ? "self-end" : "self-start"}`}>
                            <p dir="auto" className={`rounded-lg px-4 py-2 wrap-anywhere whitespace-pre-line ${mine ? "bg-navy-light text-white" : "bg-sand"}`}>{item.body}</p>
                            <p className={`mt-0.5 text-xs text-muted ${mine ? "text-end" : ""}`}>
                                {formatDateTime(item.created_at, ar)}
                                {mine && ` · ${item.read_at ? t("Read", "مقروءة") : t("Sent", "أُرسلت")}`}
                            </p>
                        </div>
                    );
                })}
            </div>
            {error && <p role="alert" className="px-4 pb-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
            {conversation.can_reply ? (
                <form onSubmit={(event) => void send(event)} className="flex items-end gap-2 border-t border-line p-3">
                    <textarea className="field resize-none" rows={2} maxLength={4000} dir="auto" value={text}
                        aria-label={t("Message", "الرسالة")} placeholder={t("Write a message…", "اكتب رسالة…")}
                        onChange={(event) => setText(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                                event.preventDefault();
                                event.currentTarget.form?.requestSubmit();
                            }
                        }} />
                    <Button type="submit" variant="primary" disabled={sending || !text.trim()}>{t("Send", "إرسال")}</Button>
                </form>
            ) : (
                <p className="border-t border-line p-4 text-center text-muted">{t("This account is no longer available.", "هذا الحساب لم يعد متاحاً.")}</p>
            )}
        </section>
    );
}
