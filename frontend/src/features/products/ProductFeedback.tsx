"use client";

import * as React from "react";
import Link from "next/link";

import { StarRating } from "@/components/ui/StarRating";
import { formatReviewDate, type FeedbackItem, type FeedbackList } from "@/lib/feedback";
import { api } from "@/lib/orders";

const GLASS = "rounded-2xl border border-white/15 bg-black/40 backdrop-blur-xl";

export function ProductFeedback({ productId }: { productId: number }) {
  const [summary, setSummary] = React.useState<FeedbackList["summary"] | null>(null);
  const [items, setItems] = React.useState<FeedbackItem[]>([]);
  const [page, setPage] = React.useState(1);
  const [pages, setPages] = React.useState(1);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [zoom, setZoom] = React.useState<string | null>(null);

  const load = React.useCallback(
    async (p: number) => {
      const r = await api<FeedbackList>(`/api/products/${productId}/feedback?page=${p}`);
      if (!r.ok || !r.data.feedback || !r.data.summary) return false;
      const data = r.data as FeedbackList;
      setSummary(data.summary);
      setPages(data.pages);
      setPage(data.page);
      setItems((prev) => (p === 1 ? data.feedback : [...prev, ...data.feedback]));
      return true;
    },
    [productId],
  );

  React.useEffect(() => {
    void load(1).then((ok) => setStatus(ok ? "ready" : "error"));
  }, [load]);

  React.useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setZoom(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom]);

  async function more() {
    setLoadingMore(true);
    await load(page + 1);
    setLoadingMore(false);
  }

  return (
    <section id="reviews" className="mt-20 scroll-mt-28" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="text-2xl font-bold text-[#f4d587]">
        Customer reviews
      </h2>

      {status === "loading" && <div className={`${GLASS} mt-6 h-32 animate-pulse`} aria-hidden />}

      {status === "error" && <p className="mt-6 text-white/70">We couldn&apos;t load the reviews right now.</p>}

      {status === "ready" && summary && summary.count === 0 && (
        <div className={`${GLASS} mt-6 px-6 py-10 text-center`}>
          <p className="text-white/85">No reviews yet.</p>
          <p className="mt-1 text-sm text-white/60">
            Customers who have received this product can review it from{" "}
            <Link href="/orders" className="text-[#f4d587] underline-offset-4 hover:underline">
              My Orders
            </Link>
            .
          </p>
        </div>
      )}

      {status === "ready" && summary && summary.count > 0 && (
        <>
          <div className={`${GLASS} mt-6 grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:items-center`}>
            <div className="text-center">
              <p className="text-5xl font-bold text-white">{summary.average.toFixed(1)}</p>
              <StarRating value={summary.average} size={20} className="mt-2" />
              <p className="mt-1 text-sm text-white/60">
                {summary.count} review{summary.count === 1 ? "" : "s"}
              </p>
            </div>
            <ul className="space-y-1.5" aria-label="Rating breakdown">
              {[5, 4, 3, 2, 1].map((n) => {
                const count = summary.distribution[n] ?? 0;
                return (
                  <li key={n} className="flex items-center gap-3 text-sm">
                    <span className="w-10 shrink-0 text-white/70">{n} star</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                      <span
                        className="block h-full rounded-full bg-[#f4d587]"
                        style={{ width: `${(count / summary.count) * 100}%` }}
                      />
                    </span>
                    <span className="w-8 shrink-0 text-right tabular-nums text-white/60">{count}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <ul className="mt-6 flex flex-col gap-4">
            {items.map((f) => (
              <li key={f.id} className={`${GLASS} p-5`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <StarRating value={f.rating} />
                    <span className="text-sm font-semibold text-white">{f.author}</span>
                  </div>
                  <span className="text-xs text-white/50">{formatReviewDate(f.createdAt)}</span>
                </div>
                <p className="mt-1 text-xs text-emerald-300">Verified purchase</p>
                {f.comment && <p className="mt-3 whitespace-pre-line leading-relaxed text-white/90">{f.comment}</p>}
                {f.images.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {f.images.map((src) => (
                      <li key={src}>
                        <button
                          type="button"
                          onClick={() => setZoom(src)}
                          aria-label="View photo"
                          className="block size-20 overflow-hidden rounded-lg border border-white/15 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#efc673]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src} alt="" className="size-full object-cover" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>

          {page < pages && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={more}
                disabled={loadingMore}
                className="rounded-lg border border-white/30 px-7 py-2.5 text-sm font-semibold transition-colors hover:border-[#efc673] disabled:opacity-60"
              >
                {loadingMore ? "Loading…" : "Show more reviews"}
              </button>
            </div>
          )}
        </>
      )}

      {zoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Review photo"
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setZoom(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="Review photo" className="max-h-full max-w-full rounded-xl object-contain" />
        </div>
      )}
    </section>
  );
}

export default ProductFeedback;