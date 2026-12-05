"use client";

import * as React from "react";

import { StarRating } from "@/components/ui/StarRating";
import { adminApi } from "@/lib/admin-api";
import { formatDateTime } from "@/lib/admin-orders";
import { formatInt } from "@/lib/admin-stats";
import { cn } from "@/lib/utils";

import { CARD } from "./ui";

type Row = {
  id: string;
  productId: number;
  productName: string;
  rating: number;
  comment: string;
  images: string[];
  author: string;
  email: string;
  hidden: boolean;
  createdAt: string;
};
type Resp = {
  total: number;
  page: number;
  pages: number;
  counts: { all: number; visible: number; hidden: number };
  feedback: Row[];
};
type Filter = "all" | "visible" | "hidden";

const CHIPS: [Filter, string][] = [
  ["all", "All"],
  ["visible", "Visible"],
  ["hidden", "Hidden"],
];

export function FeedbackPanel() {
  const [filter, setFilter] = React.useState<Filter>("all");
  const [page, setPage] = React.useState(1);
  const [data, setData] = React.useState<Resp | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const r = await adminApi<Resp>(`/api/admin/feedback?status=${filter}&page=${page}`);
    if (r.ok && r.data.feedback) {
      setData(r.data as Resp);
      setError(null);
    } else {
      setError(r.data.message ?? "We couldn't load the feedback.");
    }
  }, [filter, page]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function toggle(row: Row) {
    if (busyId) return;
    setBusyId(row.id);
    const r = await adminApi(`/api/admin/feedback/${row.id}`, { method: "PATCH", body: { hidden: !row.hidden } });
    setBusyId(null);
    if (!r.ok) {
      setError(r.data.message ?? "Something went wrong. Please try again.");
      return;
    }
    void load();
  }

  return (
    <section className={cn(CARD, "p-5 md:p-6")} aria-label="Product feedback">
      <h2 className="text-lg font-semibold text-white">Product feedback</h2>
      <p className="mt-1 text-sm text-white/60">
        Reviews from customers with completed orders. Hidden reviews disappear from the product page and its average.
      </p>

      <div role="group" aria-label="Feedback filter" className="mt-5 flex flex-wrap gap-1.5">
        {CHIPS.map(([value, label]) => (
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
            {label} <span className="ml-1 tabular-nums text-white/50">{data ? formatInt(data.counts[value]) : "–"}</span>
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-5 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      {!data ? (
        <div className="mt-5 space-y-2" aria-hidden>
          {[0, 1, 2].map((n) => (
            <div key={n} className="h-20 animate-pulse rounded-xl bg-white/5" />
          ))}
        </div>
      ) : data.feedback.length === 0 ? (
        <p className="px-2 py-10 text-center text-sm text-white/55">No feedback here yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-white/10">
          {data.feedback.map((f) => (
            <li key={f.id} className="py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{f.productName}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <StarRating value={f.rating} size={14} />
                    <span className="text-xs text-white/55">
                      {f.author} · {f.email} · {formatDateTime(f.createdAt)}
                    </span>
                    {f.hidden && (
                      <span className="rounded-full border border-white/20 px-2.5 py-0.5 text-xs font-semibold text-white/60">
                        Hidden
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === f.id}
                  onClick={() => void toggle(f)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50",
                    f.hidden
                      ? "border-emerald-300/40 text-emerald-200 hover:bg-emerald-400/10"
                      : "border-red-300/40 text-red-200 hover:bg-red-400/10",
                  )}
                >
                  {f.hidden ? "Show" : "Hide"}
                </button>
              </div>
              {f.comment && <p className="mt-2 whitespace-pre-line text-sm text-white/85">{f.comment}</p>}
              {f.images.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {f.images.map((src) => (
                    <li key={src}>
                      <a href={src} target="_blank" rel="noopener noreferrer" className="block size-16 overflow-hidden rounded-lg border border-white/15">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="Review photo" className="size-full object-cover" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      {data && data.pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-white/65">
          <button
            type="button"
            disabled={data.page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-full border border-white/20 px-4 py-1.5 transition-colors hover:border-white/40 disabled:opacity-40"
          >
            Previous
          </button>
          <span>
            Page {data.page} of {data.pages}
          </span>
          <button
            type="button"
            disabled={data.page >= data.pages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-full border border-white/20 px-4 py-1.5 transition-colors hover:border-white/40 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}

export default FeedbackPanel;