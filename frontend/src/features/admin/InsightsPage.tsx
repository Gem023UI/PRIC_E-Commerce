"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { adminApi } from "@/lib/admin-api";
import type { InsightsData, Params } from "@/lib/admin-insights";
import { formatInt, formatPeso } from "@/lib/admin-stats";
import { GOLD_GRADIENT } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { Tile, TileSkeleton, Value } from "./BusinessTiles";
import { CARD, ErrorBanner, PageHeader } from "./ui";

const GOLD = "#efc673";
const BLUE = "#7dd3fc";
const TICK = { fill: "rgba(255,255,255,0.55)", fontSize: 12 };
const TOOLTIP = {
  contentStyle: { background: "#0a0a0a", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 12 },
  labelStyle: { color: "#fff", fontWeight: 600 },
  itemStyle: { color: "rgba(255,255,255,0.85)" },
} as const;

const short = (s: string) => s.replace(/^Hillside\s+/i, "");
const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

const WEIGHTS: { key: keyof Omit<Params, "novelty">; label: string; hint: string }[] = [
  { key: "content", label: "Product similarity", hint: "Name, description and price band" },
  { key: "collab", label: "Customers also bought", hint: "Shoppers with similar baskets" },
  { key: "assoc", label: "Bought together", hint: "Products often in the same order" },
  { key: "pop", label: "Popularity", hint: "Recent best-sellers" },
];

function Section({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn(CARD, "p-5 md:p-6", className)}>
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-white/60">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-white/55">{children}</p>
);

export function InsightsPage() {
  const [data, setData] = React.useState<InsightsData | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<"train" | "summary" | null>(null);

  const load = React.useCallback(async () => {
    const r = await adminApi<InsightsData>("/api/admin/insights");
    if (r.ok && r.data.llmEnabled !== undefined) {
      setData(r.data as InsightsData);
      setError(null);
    } else {
      setError(r.data.message ?? "We couldn't load the insights.");
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function post(path: string, kind: "train" | "summary", done: string) {
    if (busy) return;
    setBusy(kind);
    setNotice(null);
    const r = await adminApi<InsightsData>(path, { method: "POST" });
    setBusy(null);
    if (!r.ok) {
      setError(r.data.message ?? "Something went wrong. Please try again.");
      return;
    }
    setError(null);
    setData(r.data as InsightsData);
    setNotice(done);
  }

  const d = data && data.trained ? data : null;
  const names = new Map(d?.products.map((p) => [p.id, short(p.name)]) ?? []);
  const nm = (id: number) => names.get(id) ?? `Product #${id}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer insights"
        subtitle="What your customers' buying patterns say, and how the recommender uses them."
      >
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void post("/api/admin/insights/retrain", "train", "The model was retrained.")}
            disabled={busy !== null}
            className="min-h-10 rounded-xl px-5 text-sm font-bold text-black transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-70"
            style={{ backgroundImage: GOLD_GRADIENT }}
          >
            {busy === "train" ? "Training…" : d ? "Retrain model" : "Train model"}
          </button>
          {d && (
            <p className="text-xs text-white/55">
              Trained {when(d.trainedAt)} · last {d.windowDays} days of orders · took {formatInt(d.durationMs)} ms
              {d.stale && " · refreshes automatically on the next customer visit"}
            </p>
          )}
        </div>
      </PageHeader>

      {notice && (
        <p role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
          {notice}
        </p>
      )}
      {error && <ErrorBanner message={error} onRetry={load} />}

      {!data ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((n) => (
            <TileSkeleton key={n} />
          ))}
        </div>
      ) : !d ? (
        <Section title="The model hasn't been trained yet">
          <p className="text-sm text-white/70">
            It trains automatically the first time a customer opens My Orders. You can also train it now with the button above.
          </p>
        </Section>
      ) : (
        <>
          {d.dataQuality === "limited" && (
            <p className="rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
              There are only {formatInt(d.kpis.orders)} orders to learn from, so treat these findings as early signals. Product
              similarity carries more weight until more orders come in.
            </p>
          )}

          {/* KPIs */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Tile label="Customers analyzed" description="Customers with at least one order in the window.">
              <Value size="lg">{formatInt(d.kpis.customers)}</Value>
            </Tile>
            <Tile label="Orders analyzed" description={`Non-cancelled orders in the last ${d.windowDays} days.`}>
              <Value size="lg">{formatInt(d.kpis.orders)}</Value>
            </Tile>
            <Tile label="Repeat buyers" description="Customers who ordered more than once.">
              <Value size="lg">{pct(d.kpis.repeatRate)}</Value>
            </Tile>
            <Tile label="Average basket" description={`About ${formatPeso(d.kpis.avgOrderValue)} per order.`}>
              <Value size="lg">{d.kpis.avgUnitsPerOrder} units</Value>
            </Tile>
          </div>

          {/* Similarity vs co-purchase + blend */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Section
              title="Do customers buy similar products together?"
              subtitle="Compares how alike two products are (name, description, price) with how often they share an order."
            >
              {d.correlation.contentVsLift.pairs < 5 ? (
                <Empty>Not enough product pairs yet.</Empty>
              ) : (
                <div>
                  <p className="text-3xl font-bold tabular-nums text-[#f4d587]">
                    {d.correlation.contentVsLift.spearman?.toFixed(2) ?? "–"}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-white">{d.correlation.contentVsLift.label}</p>
                  <p className="mt-2 text-xs text-white/55">
                    Spearman correlation across {d.correlation.contentVsLift.pairs} product pairs that were bought together at
                    least once. Near +1 means similar products tend to be bought together; near 0 means similarity doesn&apos;t
                    predict it.
                  </p>
                </div>
              )}
            </Section>

            <Section
              title="How the model blends its signals"
              subtitle={
                d.paramsSource === "backtest"
                  ? "Chosen by backtesting on your repeat customers."
                  : "Default blend, adjusted by the correlation. There are too few repeat customers to backtest."
              }
            >
              <ul className="space-y-3">
                {WEIGHTS.map((w) => (
                  <li key={w.key}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-medium text-white">
                        {w.label} <span className="text-xs font-normal text-white/50">{w.hint}</span>
                      </span>
                      <span className="tabular-nums text-white/80">{pct(d.params[w.key])}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full" style={{ width: pct(d.params[w.key]), background: GOLD }} />
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-white/55">
                {d.params.novelty >= 1
                  ? "Products a customer already buys are not ranked lower (repeat purchases are common)."
                  : "Products a customer already buys are ranked lower, to favor new discoveries."}
              </p>
            </Section>
          </div>

          {/* Frequently bought together */}
          <Section title="Frequently bought together" subtitle="Product pairs that share an order. Lift above 1 means more often than chance.">
            {d.rules.length === 0 ? (
              <Empty>No orders with more than one product yet.</Empty>
            ) : (
              <ul className="divide-y divide-white/10">
                {d.rules.map((r) => (
                  <li key={`${r.a}-${r.b}`} className="py-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-white">
                        {nm(r.a)} <span className="text-white/40">+</span> {nm(r.b)}
                      </p>
                      <p className="text-sm tabular-nums text-[#f4d587]">lift {r.lift.toFixed(2)}×</p>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(r.lift, 4) * 25}%`, background: GOLD }} />
                    </div>
                    <p className="mt-1.5 text-xs text-white/55">
                      Together in {formatInt(r.count)} orders · {pct(r.confAB)} of {nm(r.a)} orders include {nm(r.b)} ·{" "}
                      {pct(r.confBA)} of {nm(r.b)} orders include {nm(r.a)} · product similarity {r.content.toFixed(2)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* Backtest */}
          <Section
            title="How accurate are the recommendations?"
            subtitle="Backtest: each repeat customer's latest order is hidden, then we check whether the top 3 picks appear in it."
          >
            {d.evaluation.status !== "ok" ? (
              <Empty>
                Not enough data yet: {d.evaluation.eligible} customers have ordered more than once, and at least{" "}
                {d.evaluation.needed} are needed.
              </Empty>
            ) : (
              <>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { name: "This model", hit: d.evaluation.hybrid.hit * 100, prec: d.evaluation.hybrid.prec * 100 },
                        { name: "Best-sellers only", hit: d.evaluation.popularity.hit * 100, prec: d.evaluation.popularity.prec * 100 },
                        { name: "Random picks", hit: undefined, prec: d.evaluation.random.prec * 100 },
                      ]}
                      margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                    >
                      <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
                      <XAxis dataKey="name" tick={TICK} tickLine={false} axisLine={false} />
                      <YAxis tick={TICK} tickLine={false} axisLine={false} unit="%" />
                      <Tooltip {...TOOLTIP} formatter={(v) => `${Number(v).toFixed(1)}%`} />
                      <Legend wrapperStyle={{ color: "rgba(255,255,255,0.7)", fontSize: 12 }} />
                      <Bar dataKey="hit" name="Hit rate @3" fill={BLUE} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="prec" name="Precision @3" fill={GOLD} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-3 text-xs text-white/55">
                  Tested on {d.evaluation.tested} customers (settings tuned on {d.evaluation.tunedOn} others, so the test is
                  fair). Hit rate is how often at least one of the top 3 was bought; precision is the share of the 3 picks that
                  were bought.
                  {d.evaluation.hybrid.prec > d.evaluation.popularity.prec
                    ? " The model beats simply showing best-sellers."
                    : " The model isn't beating best-sellers yet, which is common with a small catalog and little data."}
                </p>
              </>
            )}
          </Section>

          {/* Segments */}
          <Section
            title="Customer segments"
            subtitle={
              d.segments
                ? `${d.segments.k} groups found by k-means clustering (separation score ${d.segments.silhouette.toFixed(2)}).`
                : "Needs at least 8 customers with orders."
            }
          >
            {!d.segments ? (
              <Empty>Not enough customers to form segments yet.</Empty>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {d.segments.segments.map((s) => (
                  <article key={s.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-semibold text-white">{s.label}</h3>
                      <span className="text-xs tabular-nums text-white/55">
                        {formatInt(s.size)} customers · {pct(s.share)}
                      </span>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-white/65">
                      <div>
                        <dt>Orders each</dt>
                        <dd className="text-sm font-semibold text-white">{s.avgOrders}</dd>
                      </div>
                      <div>
                        <dt>Spend each</dt>
                        <dd className="text-sm font-semibold text-white">{formatPeso(s.avgSpend)}</dd>
                      </div>
                      <div>
                        <dt>Last order</dt>
                        <dd className="text-sm font-semibold text-white">{s.avgRecencyDays} days ago</dd>
                      </div>
                      <div>
                        <dt>Basket</dt>
                        <dd className="text-sm font-semibold text-white">{s.avgBasketUnits} units</dd>
                      </div>
                    </dl>
                    <p className="mt-3 text-xs text-white/55">
                      Favorites: <span className="text-white/85">{s.topProducts.map((t) => nm(t.id)).join(", ") || "–"}</span>
                    </p>
                  </article>
                ))}
              </div>
            )}
          </Section>

          {/* Recommendation performance */}
          <Section
            title="Recommendation performance"
            subtitle={`Last ${d.performance.days} days. Shown counts each time a customer's My Orders page displayed a recommendation.`}
          >
            {d.performance.totals.shown === 0 ? (
              <Empty>No recommendations have been shown yet.</Empty>
            ) : (
              <>
                <p className="text-sm text-white/70">
                  <span className="text-2xl font-bold tabular-nums text-[#f4d587]">{pct(d.performance.totals.ctr, 1)}</span>{" "}
                  click rate · {formatInt(d.performance.totals.clicked)} clicks from {formatInt(d.performance.totals.shown)}{" "}
                  impressions
                </p>
                <div className="mt-4 w-full" style={{ height: Math.max(220, d.performance.perProduct.length * 40) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={d.performance.perProduct.map((p) => ({ name: short(p.name), shown: p.shown, clicked: p.clicked }))}
                      margin={{ top: 4, right: 8, left: 8, bottom: 0 }}
                    >
                      <CartesianGrid stroke="rgba(255,255,255,0.08)" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={TICK} tickLine={false} axisLine={false} />
                      <YAxis type="category" dataKey="name" width={150} tick={TICK} tickLine={false} axisLine={false} />
                      <Tooltip {...TOOLTIP} />
                      <Legend wrapperStyle={{ color: "rgba(255,255,255,0.7)", fontSize: 12 }} />
                      <Bar dataKey="shown" name="Shown" fill={BLUE} radius={[0, 4, 4, 0]} />
                      <Bar dataKey="clicked" name="Clicked" fill={GOLD} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </Section>

          {/* Optional written summary */}
          <Section
            title="Plain-English summary"
            subtitle="Optional. An LLM rewrites the numbers above as a short paragraph. Only aggregate figures are sent, never customer details."
          >
            {d.summary ? (
              <div>
                <p className="whitespace-pre-line text-sm leading-relaxed text-white/90">{d.summary.text}</p>
                <p className="mt-2 text-xs text-white/45">
                  Written {when(d.summary.generatedAt)} by {d.summary.model}
                  {d.summary.stale && " · based on an earlier training run"}
                </p>
              </div>
            ) : (
              <p className="text-sm text-white/60">No summary yet.</p>
            )}
            <button
              type="button"
              onClick={() => void post("/api/admin/insights/summary", "summary", "The summary was written.")}
              disabled={busy !== null || !d.llmEnabled}
              className="mt-4 min-h-10 rounded-xl border border-[#c8933a] px-5 text-sm font-semibold text-[#f4d587] transition-colors hover:bg-[#c8933a]/15 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === "summary" ? "Writing…" : d.summary ? "Write a new summary" : "Write summary"}
            </button>
            {!d.llmEnabled && (
              <p className="mt-2 text-xs text-white/50">Add ANTHROPIC_API_KEY to the backend .env to turn this on.</p>
            )}
          </Section>
        </>
      )}
    </div>
  );
}

export default InsightsPage;