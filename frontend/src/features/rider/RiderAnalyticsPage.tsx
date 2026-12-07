"use client";

import * as React from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { StarRating } from "@/components/ui/StarRating";
import { adminApi } from "@/lib/admin-api";
import { formatInt } from "@/lib/admin-stats";
import { formatReviewDate } from "@/lib/feedback";
import { cn } from "@/lib/utils";

type Range = "7" | "30" | "90" | "all";
type Review = { id: string; rating: number; comment: string; author: string; createdAt: string };
type Analytics = {
  range: Range;
  delivered: { total: number; inRange: number };
  byWeekday: { day: string; orders: number }[];
  rating: { average: number; count: number; distribution: Record<number, number> };
  reviews: { page: number; pages: number; total: number; feedback: Review[] };
};

const RANGES: [Range, string][] = [
  ["7", "7 days"],
  ["30", "30 days"],
  ["90", "90 days"],
  ["all", "All time"],
];
const RANGE_TEXT: Record<Range, string> = {
  "7": "in the last 7 days",
  "30": "in the last 30 days",
  "90": "in the last 90 days",
  all: "all time",
};

const CARD = "rounded-2xl border border-white/10 bg-black p-5";
const GOLD = "#efc673";
const TICK = { fill: "rgba(255,255,255,0.55)", fontSize: 12 };

export function RiderAnalyticsPage() {
  const [range, setRange] = React.useState<Range>("30");
  const [data, setData] = React.useState<Analytics | null>(null);
  const [reviews, setReviews] = React.useState<Review[]>([]);
  const [page, setPage] = React.useState(1);
  const [pages, setPages] = React.useState(1);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);

  React.useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    (async () => {
      try {
        const r = await adminApi<Analytics>(`/api/rider/analytics?range=${range}`, { signal: ctrl.signal });
        if (r.ok && r.data.byWeekday) {
          const d = r.data as Analytics;
          setData(d);
          setReviews(d.reviews.feedback);
          setPage(d.reviews.page);
          setPages(d.reviews.pages);
          setError(null);
        } else {
          setError("We couldn't load your analytics.");
        }
      } catch {
        return;
      }
      setLoading(false);
    })();
    return () => ctrl.abort();
  }, [range]);

  async function more() {
    setLoadingMore(true);
    const r = await adminApi<{ feedback: Review[]; page: number; pages: number }>(
      `/api/rider/reviews?page=${page + 1}`,
    );
    setLoadingMore(false);
    if (r.ok && r.data.feedback) {
      setReviews((prev) => [...prev, ...r.data.feedback!]);
      setPage(r.data.page ?? page + 1);
      setPages(r.data.pages ?? pages);
    }
  }

  const hasDeliveries = !!data && data.delivered.inRange > 0;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Analytics</h1>
        <p className="mt-1 text-sm text-white/60">Your ratings and delivery activity.</p>
      </div>

      <div role="group" aria-label="Period" className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {RANGES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={range === value}
            onClick={() => setRange(value)}
            className={cn(
              "shrink-0 rounded-full border px-4 py-2 text-sm transition-colors",
              range === value
                ? "border-[#efc673]/60 bg-[#efc673]/15 font-semibold text-[#f4d587]"
                : "border-white/15 bg-white/5 text-white/70 hover:border-white/30",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      {!data ? (
        <div className="space-y-3" aria-hidden>
          <div className="h-28 animate-pulse rounded-2xl bg-white/5" />
          <div className="h-64 animate-pulse rounded-2xl bg-white/5" />
        </div>
      ) : (
        <div className={cn("space-y-4 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
          {/* Totals */}
          <div className="grid grid-cols-2 gap-3">
            <section className={CARD}>
              <p className="text-xs uppercase tracking-widest text-white/50">Total delivered</p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-[#f4d587]">{formatInt(data.delivered.total)}</p>
              <p className="mt-1 text-xs text-white/50">All time</p>
            </section>
            <section className={CARD}>
              <p className="text-xs uppercase tracking-widest text-white/50">Delivered</p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-white">{formatInt(data.delivered.inRange)}</p>
              <p className="mt-1 text-xs text-white/50">{RANGE_TEXT[data.range]}</p>
            </section>
          </div>

          {/* Weekday chart */}
          <section className={CARD}>
            <h2 className="text-base font-semibold text-white">Deliveries by day of the week</h2>
            <p className="mt-1 text-xs text-white/55">Orders you delivered {RANGE_TEXT[data.range]}, totaled per weekday.</p>
            <div className="mt-4 h-56 w-full">
              {!hasDeliveries ? (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-white/10 text-center text-sm text-white/55">
                  No deliveries in this period yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.byWeekday} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
                    <XAxis dataKey="day" tick={TICK} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} tick={TICK} tickLine={false} axisLine={false} />
                    <Tooltip
                      cursor={{ stroke: "rgba(255,255,255,0.2)" }}
                      contentStyle={{ background: "#0a0a0a", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 12 }}
                      labelStyle={{ color: "#fff", fontWeight: 600 }}
                      itemStyle={{ color: "rgba(255,255,255,0.85)" }}
                      formatter={(v) => [`${formatInt(Number(v))} orders`, "Delivered"]}
                    />
                    <Line type="monotone" dataKey="orders" stroke={GOLD} strokeWidth={2.5} dot={{ r: 4, fill: GOLD }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          {/* Ratings */}
          <section className={CARD}>
            <h2 className="text-base font-semibold text-white">Customer ratings</h2>
            {data.rating.count === 0 ? (
              <p className="mt-3 text-sm text-white/55">No ratings yet. They appear here after customers rate your deliveries.</p>
            ) : (
              <div className="mt-4 grid gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
                <div className="text-center">
                  <p className="text-5xl font-bold text-white">{data.rating.average.toFixed(1)}</p>
                  <StarRating value={data.rating.average} size={20} className="mt-2" />
                  <p className="mt-1 text-sm text-white/60">
                    {formatInt(data.rating.count)} rating{data.rating.count === 1 ? "" : "s"}
                  </p>
                </div>
                <ul className="space-y-1.5" aria-label="Rating breakdown">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const c = data.rating.distribution[n] ?? 0;
                    return (
                      <li key={n} className="flex items-center gap-3 text-sm">
                        <span className="w-10 shrink-0 text-white/70">{n} star</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                          <span className="block h-full rounded-full bg-[#f4d587]" style={{ width: `${(c / data.rating.count) * 100}%` }} />
                        </span>
                        <span className="w-8 shrink-0 text-right tabular-nums text-white/60">{c}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>

          {/* Comments */}
          <section className={CARD}>
            <h2 className="text-base font-semibold text-white">Comments</h2>
            {reviews.length === 0 ? (
              <p className="mt-3 text-sm text-white/55">No comments yet.</p>
            ) : (
              <>
                <ul className="mt-3 divide-y divide-white/10">
                  {reviews.map((r) => (
                    <li key={r.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StarRating value={r.rating} size={14} />
                          <span className="text-sm font-semibold text-white">{r.author}</span>
                        </div>
                        <span className="text-xs text-white/45">{formatReviewDate(r.createdAt)}</span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-white/85">{r.comment}</p>
                    </li>
                  ))}
                </ul>
                {page < pages && (
                  <button
                    type="button"
                    onClick={() => void more()}
                    disabled={loadingMore}
                    className="mt-3 min-h-11 w-full rounded-xl border border-white/25 text-sm font-semibold text-white/85 transition-colors hover:border-[#efc673] disabled:opacity-60"
                  >
                    {loadingMore ? "Loading…" : "Show more"}
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default RiderAnalyticsPage;