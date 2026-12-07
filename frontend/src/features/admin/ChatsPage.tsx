"use client";

import * as React from "react";

import { adminApi } from "@/lib/admin-api";
import { formatDateTime } from "@/lib/admin-orders";
import { formatInt } from "@/lib/admin-stats";
import { formatChatTime } from "@/lib/chat";
import { cn } from "@/lib/utils";

import { ModalShell } from "./form-bits";
import { CARD, ErrorBanner, PageHeader } from "./ui";

type Session = {
  orderId: string;
  trackingCode: string;
  customerName: string;
  riderName: string;
  orderStatus: string;
  messages: number;
  firstAt: string;
  lastAt: string;
  expiresAt: string;
  daysLeft: number;
  expiringSoon: boolean;
};
type ListResp = { total: number; page: number; pages: number; counts: { all: number; soon: number }; sessions: Session[] };
type Detail = { session: Session; messages: { id: string; from: "customer" | "rider"; text: string; at: string }[] };
type Filter = "all" | "soon";
type Notice = { type: "success" | "error"; message: string } | null;

const BTN = "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50";

const daysText = (n: number) => (n <= 0 ? "less than a day" : `${n} day${n === 1 ? "" : "s"}`);

export function ChatsPage() {
  const [filter, setFilter] = React.useState<Filter>("all");
  const [search, setSearch] = React.useState("");
  const [query, setQuery] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [data, setData] = React.useState<ListResp | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<Notice>(null);
  const [viewing, setViewing] = React.useState<string | null>(null);
  const [confirmId, setConfirmId] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Search runs a moment after typing stops.
  React.useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = React.useCallback(async () => {
    const r = await adminApi<ListResp>(
      `/api/admin/chats?filter=${filter}&page=${page}&search=${encodeURIComponent(query)}`,
    );
    if (r.ok && r.data.sessions) {
      setData(r.data as ListResp);
      setError(null);
    } else {
      setError(r.data.message ?? "We couldn't load the chats.");
    }
  }, [filter, page, query]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function erase(orderId: string, code: string) {
    if (busyId) return;
    setBusyId(orderId);
    const r = await adminApi(`/api/admin/chats/${orderId}`, { method: "DELETE" });
    setBusyId(null);
    setConfirmId(null);
    if (!r.ok) {
      setNotice({ type: "error", message: r.data.message ?? "Something went wrong. Please try again." });
      return;
    }
    setViewing(null);
    setNotice({ type: "success", message: `The chat for ${code} was erased.` });
    void load();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Chats"
        subtitle="Rider and customer conversations from deliveries, newest first. Each chat is deleted automatically 30 days after its last message."
      />

      {notice && (
        <p
          role={notice.type === "error" ? "alert" : "status"}
          className={cn(
            "rounded-xl border px-4 py-2.5 text-sm",
            notice.type === "error"
              ? "border-red-400/30 bg-red-500/10 text-red-200"
              : "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
          )}
        >
          {notice.message}
        </p>
      )}
      {error && <ErrorBanner message={error} onRetry={load} />}

      <section className={cn(CARD, "p-5 md:p-6")} aria-label="Chat sessions">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Filter" className="flex gap-1.5">
            {(
              [
                ["all", "All", data?.counts.all],
                ["soon", "Deleting soon", data?.counts.soon],
              ] as const
            ).map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => {
                  setFilter(value);
                  setPage(1);
                }}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
                  filter === value
                    ? "border-[#efc673]/60 bg-[#efc673]/15 font-semibold text-[#f4d587]"
                    : "border-white/15 bg-white/5 text-white/70 hover:border-white/30 hover:text-white",
                )}
              >
                {label} <span className="ml-1 tabular-nums text-white/50">{count === undefined ? "–" : formatInt(count)}</span>
              </button>
            ))}
          </div>
          <label className="min-w-[14rem] flex-1 sm:max-w-xs">
            <span className="sr-only">Search chats</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order code, customer or rider"
              className="min-h-10 w-full rounded-xl border border-white/15 bg-white/5 px-4 text-sm text-white outline-none placeholder:text-white/40 focus-visible:border-[#efc673] focus-visible:ring-2 focus-visible:ring-[#efc673]/50"
            />
          </label>
        </div>

        {!data ? (
          <div className="mt-5 space-y-2" aria-hidden>
            {[0, 1, 2].map((n) => (
              <div key={n} className="h-20 animate-pulse rounded-xl bg-white/5" />
            ))}
          </div>
        ) : data.sessions.length === 0 ? (
          <p className="px-2 py-10 text-center text-sm text-white/55">
            {filter === "soon" ? "No chats are about to be deleted." : "No chats yet. They appear once a rider and customer message each other."}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-white/10">
            {data.sessions.map((s) => (
              <li key={s.orderId} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                <div className="min-w-[14rem] flex-1">
                  <p className="font-mono text-sm font-bold tracking-wide text-[#f4d587]">{s.trackingCode}</p>
                  <p className="mt-0.5 text-sm text-white/80">
                    {s.customerName || "Customer"} <span className="text-white/40">with rider</span> {s.riderName || "–"}
                  </p>
                  <p className="mt-0.5 text-xs text-white/50">
                    {formatInt(s.messages)} message{s.messages === 1 ? "" : "s"} · last {formatDateTime(s.lastAt)}
                  </p>
                </div>

                <div className="w-48 shrink-0 text-xs">
                  {s.expiringSoon ? (
                    <span className="inline-block rounded-full border border-amber-300/40 bg-amber-400/10 px-2.5 py-1 font-semibold text-amber-200">
                      Deletes in {daysText(s.daysLeft)}
                    </span>
                  ) : (
                    <span className="text-white/50">Deletes {formatDateTime(s.expiresAt)}</span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setViewing(s.orderId)} className={cn(BTN, "border-[#c8933a] text-[#f4d587] hover:bg-[#c8933a]/15")}>
                    View
                  </button>
                  {confirmId === s.orderId ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === s.orderId}
                        onClick={() => void erase(s.orderId, s.trackingCode)}
                        className={cn(BTN, "border-transparent bg-red-500/90 text-white hover:bg-red-500")}
                      >
                        Yes, erase
                      </button>
                      <button type="button" onClick={() => setConfirmId(null)} className={cn(BTN, "border-white/20 text-white/80 hover:border-white/40")}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setConfirmId(s.orderId)} className={cn(BTN, "border-red-300/40 text-red-200 hover:bg-red-400/10")}>
                      Erase
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {data && data.pages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm text-white/65">
            <button type="button" disabled={data.page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-full border border-white/20 px-4 py-1.5 hover:border-white/40 disabled:opacity-40">
              Previous
            </button>
            <span>
              Page {data.page} of {data.pages}
            </span>
            <button type="button" disabled={data.page >= data.pages} onClick={() => setPage((p) => p + 1)} className="rounded-full border border-white/20 px-4 py-1.5 hover:border-white/40 disabled:opacity-40">
              Next
            </button>
          </div>
        )}
      </section>

      {viewing && <ChatViewer orderId={viewing} busy={busyId === viewing} onClose={() => setViewing(null)} onErase={erase} />}
    </div>
  );
}

function ChatViewer({
  orderId,
  busy,
  onClose,
  onErase,
}: {
  orderId: string;
  busy: boolean;
  onClose: () => void;
  onErase: (orderId: string, code: string) => void;
}) {
  const [detail, setDetail] = React.useState<Detail | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState(false);

  React.useEffect(() => {
    const ctrl = new AbortController();
    (async () => {
      try {
        const r = await adminApi<Detail>(`/api/admin/chats/${orderId}`, { signal: ctrl.signal });
        if (r.ok && r.data.messages) setDetail(r.data as Detail);
        else setError(r.status === 404 ? "This chat no longer exists." : "We couldn't load this chat.");
      } catch {
        /* aborted */
      }
    })();
    return () => ctrl.abort();
  }, [orderId]);

  const s = detail?.session;

  return (
    <ModalShell
      title={s ? `Chat for ${s.trackingCode}` : "Chat"}
      subtitle={s ? `${s.customerName || "Customer"} and rider ${s.riderName || "–"}` : undefined}
      wide
      onClose={onClose}
    >
      {error && (
        <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}
      {!detail && !error && <div className="h-48 animate-pulse rounded-xl bg-white/5" aria-hidden />}

      {detail && s && (
        <>
          {s.expiringSoon && (
            <p className="mb-3 rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-2.5 text-sm text-amber-100">
              This chat will be deleted automatically in {daysText(s.daysLeft)}.
            </p>
          )}
          <div className="flex max-h-[26rem] flex-col gap-2 overflow-y-auto rounded-xl bg-white/[0.03] p-3">
            {detail.messages.map((m) => (
              <div key={m.id} className={cn("max-w-[85%]", m.from === "rider" ? "self-end" : "self-start")}>
                <p className="mb-0.5 px-1 text-[10px] uppercase tracking-wide text-white/40">
                  {m.from === "rider" ? `Rider ${s.riderName}` : `Customer ${s.customerName}`}
                </p>
                <p
                  className={cn(
                    "whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm",
                    m.from === "rider" ? "rounded-br-md bg-[#efc673] text-black" : "rounded-bl-md bg-white/12 text-white",
                  )}
                >
                  {m.text}
                </p>
                <p className={cn("mt-0.5 px-1 text-[10px] text-white/40", m.from === "rider" && "text-right")}>
                  {formatDateTime(m.at)} · {formatChatTime(m.at)}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-white/50">Read-only. Deleted automatically on {formatDateTime(s.expiresAt)}.</p>
            {confirm ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onErase(orderId, s.trackingCode)}
                  className={cn(BTN, "border-transparent bg-red-500/90 text-white hover:bg-red-500")}
                >
                  Yes, erase this chat
                </button>
                <button type="button" onClick={() => setConfirm(false)} className={cn(BTN, "border-white/20 text-white/80 hover:border-white/40")}>
                  Cancel
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirm(true)} className={cn(BTN, "border-red-300/40 text-red-200 hover:bg-red-400/10")}>
                Erase this chat
              </button>
            )}
          </div>
        </>
      )}
    </ModalShell>
  );
}

export default ChatsPage;