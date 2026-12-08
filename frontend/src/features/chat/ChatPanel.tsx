"use client";

import * as React from "react";

import {
  ADMIN_CONTACT_EMAIL,
  CHAT_RETENTION_DAYS,
  MAX_CHAT_LENGTH,
  formatChatTime,
  mergeMessages,
  type ChatMessage,
  type ChatRequest,
} from "@/lib/chat";
import { GOLD_GRADIENT } from "@/lib/theme";
import { cn } from "@/lib/utils";

const POLL_MS = 3000;

export function ChatNotice() {
  return (
    <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs leading-relaxed text-white/65">
      <span className="font-semibold text-[#f4d587]">Please note: </span>
      messages in this chat are kept for {CHAT_RETENTION_DAYS} days for dispute handling and can be reviewed by the admin. If
      there are violations or misconduct from either side, contact the admin immediately at{" "}
      <a href={`mailto:${ADMIN_CONTACT_EMAIL}`} className="font-semibold text-[#f4d587] underline-offset-2 hover:underline">
        {ADMIN_CONTACT_EMAIL}
      </a>
      .
    </p>
  );
}

export default function ChatPanel({
  base,
  request,
  me,
  otherName,
  quickReplies,
  onClosed,
}: {
  /** e.g. /api/orders/<id>/chat or /api/rider/orders/<id>/chat */
  base: string;
  request: ChatRequest;
  me: "customer" | "rider";
  otherName: string;
  quickReplies?: string[];
  /** Called when the server says the delivery ended and the chat is closed. */
  onClosed?: () => void;
}) {
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  const [text, setText] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState("");
  const [closed, setClosed] = React.useState(false);

  const listRef = React.useRef<HTMLDivElement>(null);
  const lastAt = React.useRef<string | null>(null);
  const requestRef = React.useRef(request);
  const onClosedRef = React.useRef(onClosed);
  requestRef.current = request;
  onClosedRef.current = onClosed;

  // Check for new messages every few seconds while the page is visible.
  React.useEffect(() => {
    let alive = true;
    let busy = false;
    let id: ReturnType<typeof setInterval> | undefined;

    const tick = async () => {
      if (!alive || busy || document.visibilityState !== "visible") return;
      busy = true;
      const q = lastAt.current ? `?after=${encodeURIComponent(lastAt.current)}` : "";
      const r = await requestRef.current(`${base}${q}`);
      busy = false;
      if (!alive) return;

      if (r.status === 409 && r.data.code === "chat_closed") {
        if (id) clearInterval(id);
        setClosed(true);
        onClosedRef.current?.();
        return;
      }
      if (!r.ok) return;
      const incoming = (r.data.messages ?? []) as ChatMessage[];
      setLoaded(true);
      if (incoming.length > 0) {
        lastAt.current = incoming[incoming.length - 1]!.at;
        setMessages((prev) => mergeMessages(prev, incoming));
      }
    };

    void tick();
    id = setInterval(() => void tick(), POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      if (id) clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [base]);

  React.useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  async function send(raw: string) {
    const body = raw.trim();
    if (!body || sending || closed) return;
    setSending(true);
    setError("");
    const r = await requestRef.current(base, { method: "POST", body: { text: body } });
    setSending(false);

    if (r.ok && r.data.message) {
      // lastAt is left alone so a message the other side sent a moment ago still arrives on the next check.
      setMessages((prev) => mergeMessages(prev, [r.data.message as unknown as ChatMessage]));
      setText("");
      return;
    }
    if (r.status === 409 && r.data.code === "chat_closed") {
      setClosed(true);
      onClosedRef.current?.();
      return;
    }
    setError(r.data.errors?.text ?? r.data.message ?? "We couldn't send that. Please try again.");
  }

  return (
    <section aria-label={`Chat with ${otherName}`} className="mt-2 rounded-2xl border border-white/15 bg-black/50 p-3 backdrop-blur-xl">
      <ChatNotice />

      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        className="mt-3 flex h-72 flex-col gap-2 overflow-y-auto rounded-xl bg-white/[0.03] p-3"
      >
        {!loaded && !closed && <p className="m-auto text-sm text-white/50">Loading…</p>}
        {loaded && messages.length === 0 && (
          <p className="m-auto text-center text-sm text-white/50">
            No messages yet. Say hello to {otherName}.
          </p>
        )}
        {messages.map((m) => {
          const mine = m.from === me;
          return (
            <div key={m.id} className={cn("max-w-[85%]", mine ? "self-end" : "self-start")}>
              <p
                className={cn(
                  "whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm",
                  mine ? "rounded-br-md bg-[#efc673] text-black" : "rounded-bl-md bg-white/12 text-white",
                )}
              >
                {m.text}
              </p>
              <p className={cn("mt-0.5 px-1 text-[10px] text-white/40", mine && "text-right")}>{formatChatTime(m.at)}</p>
            </div>
          );
        })}
      </div>

      {closed ? (
        <p role="status" className="mt-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-center text-sm text-white/70">
          This chat has ended with the delivery.
        </p>
      ) : (
        <>
          {quickReplies && quickReplies.length > 0 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {quickReplies.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => void send(q)}
                  className="shrink-0 rounded-full border border-[#c8933a]/60 px-3.5 py-2 text-xs font-semibold text-[#f4d587] transition-colors hover:bg-[#c8933a]/15 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
            className="mt-2 flex items-center gap-2"
            noValidate
          >
            <input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError("");
              }}
              maxLength={MAX_CHAT_LENGTH}
              aria-label={`Message ${otherName}`}
              placeholder="Type a message"
              autoComplete="off"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/20 bg-white/5 px-3.5 text-base text-white outline-none placeholder:text-white/40 focus-visible:border-[#efc673] focus-visible:ring-2 focus-visible:ring-[#efc673]/60 sm:text-sm"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="min-h-11 shrink-0 rounded-xl px-5 text-sm font-bold text-black transition-opacity disabled:opacity-50"
              style={{ backgroundImage: GOLD_GRADIENT }}
            >
              {sending ? "…" : "Send"}
            </button>
          </form>
          <div className="mt-1 flex min-h-5 items-center justify-between gap-3 px-1 text-xs">
            <p role="alert" className="text-red-300">
              {error}
            </p>
            <p className="ml-auto tabular-nums text-white/40">
              {text.length}/{MAX_CHAT_LENGTH}
            </p>
          </div>
        </>
      )}
    </section>
  );
}