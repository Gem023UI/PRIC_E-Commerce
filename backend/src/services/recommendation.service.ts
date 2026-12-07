import { Order } from "../database/models/order.model";
import { Product } from "../database/models/product.model";
import { RecModel, RecStat } from "../database/models/recommendation.model";
import { manilaToday } from "../utils/dates";
import { logger } from "../utils/logger";
import { llmConfigured } from "./llmSummary.service";
import {
  buildCore,
  correlations,
  defaultParams,
  evaluate,
  explain,
  profileOf,
  rank,
  scoreItems,
  segmentCustomers,
  topRules,
  type Basket,
  type CustomerData,
  type Evaluation,
  type Params,
  type ProductInfo,
  type Rule,
  type ScoreCore,
  type SegmentResult,
  type Source,
} from "./ml/recommender";

const DAY = 86_400_000;
const WINDOW_DAYS = 180;
const STALE_MS = 24 * 3_600_000;
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const matrix4 = (m: number[][]) => m.map((row) => row.map(r4));

type StoredModel = ScoreCore & { params: Params };

type CorrStat = { pearson: number | null; spearman: number | null; pairs: number; label: string };
type Report = {
  products: { id: number; name: string }[];
  kpis: {
    customers: number;
    orders: number;
    repeatBuyers: number;
    repeatRate: number;
    avgUnitsPerOrder: number;
    avgOrderValue: number;
  };
  params: Params;
  paramsSource: "backtest" | "correlation";
  evaluation: Evaluation;
  correlation: { contentVsLift: CorrStat; contentVsCollab: CorrStat };
  rules: Rule[];
  segments: SegmentResult | null;
  dataQuality: "ok" | "limited";
};

type Summary = { text: string; model: string; generatedAt: Date; forTrainedAt: Date };
type ModelDoc = {
  trainedAt: Date;
  durationMs: number;
  windowDays: number;
  model: StoredModel;
  report: Report;
  summary: Summary | null;
};

/* ----------------------------------- loading ----------------------------------- */

async function loadProducts(): Promise<ProductInfo[]> {
  const rows = (await Product.find({ deletedAt: null, published: true })
    .sort({ productId: 1 })
    .lean()) as unknown as { productId: number; name: string; description?: string; price: number }[];
  return rows.map((p) => ({ id: p.productId, name: p.name, text: `${p.name}. ${p.description ?? ""}`, price: p.price }));
}

async function loadCustomers(now: number): Promise<CustomerData[]> {
  const since = new Date(now - WINDOW_DAYS * DAY);
  const rows = await Order.aggregate<{
    _id: string;
    orders: { at: Date; items: { productId: number; quantity: number; price: number }[] }[];
  }>([
    { $match: { status: { $ne: "cancelled" }, createdAt: { $gte: since } } },
    { $sort: { createdAt: 1 } },
    { $project: { email: 1, createdAt: 1, "items.productId": 1, "items.quantity": 1, "items.price": 1 } },
    { $group: { _id: "$email", orders: { $push: { at: "$createdAt", items: "$items" } } } },
    { $sort: { _id: 1 } },
  ]);

  return rows.map((r) => ({
    orders: r.orders.map((o) => {
      const items = new Map<number, number>();
      let value = 0;
      for (const it of o.items) {
        items.set(it.productId, (items.get(it.productId) ?? 0) + it.quantity);
        value += it.price * it.quantity;
      }
      return { at: o.at.getTime(), items, value };
    }),
  }));
}

async function userBaskets(email: string): Promise<Basket[]> {
  const rows = (await Order.find({ email, status: { $ne: "cancelled" } })
    .sort({ createdAt: 1 })
    .limit(200)
    .select("createdAt items.productId items.quantity")
    .lean()) as unknown as { createdAt: Date; items: { productId: number; quantity: number }[] }[];
  return rows.map((o) => ({
    at: o.createdAt.getTime(),
    items: new Map(o.items.map((i) => [i.productId, i.quantity])),
    value: 0,
  }));
}

type LiveProduct = { id: number; name: string; image: string; price: number; stock: number };

async function livePublic(): Promise<LiveProduct[]> {
  const rows = (await Product.find({ deletedAt: null, published: true })
    .sort({ productId: 1 })
    .select("productId name image price stock")
    .lean()) as unknown as { productId: number; name: string; image: string; price: number; stock: number }[];
  return rows.map((p) => ({ id: p.productId, name: p.name, image: p.image, price: p.price, stock: p.stock }));
}

/* ----------------------------------- training ----------------------------------- */

let training: Promise<void> | null = null;

/** Trains and saves the model. Concurrent callers share one run. */
export function trainModel(): Promise<void> {
  if (!training) {
    training = runTraining().finally(() => {
      training = null;
    });
  }
  return training;
}

async function runTraining() {
  const t0 = Date.now();
  const [products, customers] = await Promise.all([loadProducts(), loadCustomers(t0)]);
  if (products.length === 0) throw new Error("There are no published products to train on.");

  const core = buildCore(customers, products, t0);
  const correlation = correlations(core);
  const fallback = defaultParams(correlation.contentVsLift.spearman);
  const evaluation = evaluate(customers, products, t0, fallback);
  const params = evaluation.status === "ok" ? evaluation.servingParams : fallback;

  const buyers = customers.filter((c) => c.orders.length > 0);
  const repeat = buyers.filter((c) => c.orders.length >= 2).length;
  let units = 0;
  let value = 0;
  for (const c of buyers) {
    for (const o of c.orders) {
      value += o.value;
      for (const q of o.items.values()) units += q;
    }
  }

  const report: Report = {
    products: products.map((p) => ({ id: p.id, name: p.name })),
    kpis: {
      customers: buyers.length,
      orders: core.totalOrders,
      repeatBuyers: repeat,
      repeatRate: buyers.length ? Math.round((repeat / buyers.length) * 1000) / 1000 : 0,
      avgUnitsPerOrder: core.totalOrders ? Math.round((units / core.totalOrders) * 10) / 10 : 0,
      avgOrderValue: core.totalOrders ? Math.round(value / core.totalOrders) : 0,
    },
    params,
    paramsSource: evaluation.status === "ok" ? "backtest" : "correlation",
    evaluation,
    correlation,
    rules: topRules(core),
    segments: segmentCustomers(customers, t0, products.length),
    dataQuality: core.totalOrders < 30 ? "limited" : "ok",
  };

  const model: StoredModel = {
    ids: core.ids,
    content: matrix4(core.content),
    collab: matrix4(core.collab),
    assoc: matrix4(core.assoc),
    pop: core.pop.map(r4),
    params,
  };

  await RecModel.findOneAndUpdate(
    { key: "current" },
    { $set: { trainedAt: new Date(t0), durationMs: Date.now() - t0, windowDays: WINDOW_DAYS, model, report } },
    { upsert: true },
  );
  logger.info({ orders: core.totalOrders, customers: buyers.length, ms: Date.now() - t0 }, "Recommender trained");
}

async function loadDoc(): Promise<ModelDoc | null> {
  return (await RecModel.findOne({ key: "current" }).lean()) as unknown as ModelDoc | null;
}

/** The saved model; trains it if there isn't one, and retrains in the background when it is stale. */
async function ensureModel(): Promise<ModelDoc | null> {
  let doc = await loadDoc();
  if (!doc) {
    try {
      await trainModel();
      doc = await loadDoc();
    } catch (err) {
      logger.error({ err }, "Recommender training failed");
      return null;
    }
  } else if (Date.now() - doc.trainedAt.getTime() > STALE_MS) {
    void trainModel().catch((err) => logger.error({ err }, "Background recommender retraining failed"));
  }
  return doc;
}

/* ---------------------------------- recommending ---------------------------------- */

export type Recommendation = {
  id: number;
  name: string;
  image: string;
  price: number;
  stock: number;
  reason: string;
  source: Source;
};

const REASONS: Record<Source, (via: string) => string> = {
  assoc: (v) => `Often bought together with ${v}`,
  collab: (v) => `Customers who order ${v} also order this`,
  content: (v) => `Similar to ${v}, which you ordered`,
  pop: () => "Popular with other customers",
};

const toRec = (p: LiveProduct, source: Source, via?: string): Recommendation => ({
  id: p.id,
  name: p.name,
  image: p.image,
  price: p.price,
  stock: p.stock,
  reason: REASONS[source](via ?? ""),
  source,
});

async function popularityFallback(available: LiveProduct[], limit: number): Promise<Recommendation[]> {
  const since = new Date(Date.now() - 90 * DAY);
  const rows = await Order.aggregate<{ _id: number; units: number }>([
    { $match: { status: { $ne: "cancelled" }, createdAt: { $gte: since } } },
    { $unwind: "$items" },
    { $group: { _id: "$items.productId", units: { $sum: "$items.quantity" } } },
  ]);
  const units = new Map(rows.map((r) => [r._id, r.units]));
  return available
    .slice()
    .sort((a, b) => (units.get(b.id) ?? 0) - (units.get(a.id) ?? 0) || a.id - b.id)
    .slice(0, limit)
    .map((p) => toRec(p, "pop"));
}

async function recordShown(ids: number[]) {
  if (ids.length === 0) return;
  try {
    const day = manilaToday();
    await RecStat.bulkWrite(
      ids.map((productId) => ({
        updateOne: { filter: { productId, day }, update: { $inc: { shown: 1 } }, upsert: true },
      })),
    );
  } catch (err) {
    logger.warn({ err }, "Could not record recommendation impressions");
  }
}

export async function recordClick(productId: number) {
  try {
    if (!(await Product.exists({ productId, deletedAt: null, published: true }))) return;
    await RecStat.updateOne({ productId, day: manilaToday() }, { $inc: { clicked: 1 } }, { upsert: true });
  } catch (err) {
    logger.warn({ err }, "Could not record recommendation click");
  }
}

export async function recommendFor(email: string, limit = 3) {
  const [doc, live, baskets] = await Promise.all([ensureModel(), livePublic(), userBaskets(email)]);
  const available = live.filter((p) => p.stock > 0);

  if (!doc) {
    const recommendations = await popularityFallback(available, limit);
    void recordShown(recommendations.map((r) => r.id));
    return { recommendations, source: "popularity" as const, trainedAt: null };
  }

  const m = doc.model;
  const known = new Set(m.ids);
  if (live.some((p) => !known.has(p.id))) {
    void trainModel().catch((err) => logger.error({ err }, "Background recommender retraining failed"));
  }

  const byId = new Map(live.map((p) => [p.id, p]));
  const profile = profileOf(baskets, m.ids, Date.now());
  const { score, part } = scoreItems(m, m.params, profile);
  const top = rank(score, (j) => (byId.get(m.ids[j]!)?.stock ?? 0) > 0).slice(0, limit);

  const recommendations = top.map((j) => {
    const p = byId.get(m.ids[j]!)!;
    const { source, via } = explain(m, m.params, profile, part, j);
    return toRec(p, source, via !== null ? (byId.get(via)?.name ?? "") : undefined);
  });

  void recordShown(recommendations.map((r) => r.id));
  return { recommendations, source: "model" as const, trainedAt: doc.trainedAt.toISOString() };
}

/* ---------------------------------- admin payload ---------------------------------- */

export type Performance = {
  days: number;
  totals: { shown: number; clicked: number; ctr: number };
  perProduct: { id: number; name: string; shown: number; clicked: number; ctr: number }[];
};

async function performance(names: Map<number, string>): Promise<Performance> {
  const days = 30;
  const since = manilaToday(new Date(Date.now() - days * DAY));
  const rows = await RecStat.aggregate<{ _id: number; shown: number; clicked: number }>([
    { $match: { day: { $gte: since } } },
    { $group: { _id: "$productId", shown: { $sum: "$shown" }, clicked: { $sum: "$clicked" } } },
    { $sort: { shown: -1 } },
  ]);
  const shown = rows.reduce((s, r) => s + r.shown, 0);
  const clicked = rows.reduce((s, r) => s + r.clicked, 0);
  return {
    days,
    totals: { shown, clicked, ctr: shown ? Math.round((clicked / shown) * 1000) / 1000 : 0 },
    perProduct: rows.map((r) => ({
      id: r._id,
      name: names.get(r._id) ?? `Product #${r._id}`,
      shown: r.shown,
      clicked: r.clicked,
      ctr: r.shown ? Math.round((r.clicked / r.shown) * 1000) / 1000 : 0,
    })),
  };
}

export type TrainedInsights = Report & {
  trained: true;
  llmEnabled: boolean;
  trainedAt: string;
  durationMs: number;
  windowDays: number;
  stale: boolean;
  performance: Performance;
  summary: { text: string; model: string; generatedAt: string; stale: boolean } | null;
};
export type Insights =
  | { trained: false; llmEnabled: boolean; performance: Performance }
  | TrainedInsights;

export async function getInsights(): Promise<Insights> {
  const doc = await loadDoc();
  if (!doc) return { trained: false, llmEnabled: llmConfigured(), performance: await performance(new Map()) };

  const names = new Map(doc.report.products.map((p) => [p.id, p.name]));
  const s = doc.summary;
  return {
    ...doc.report,
    trained: true,
    llmEnabled: llmConfigured(),
    trainedAt: doc.trainedAt.toISOString(),
    durationMs: doc.durationMs,
    windowDays: doc.windowDays,
    stale: Date.now() - doc.trainedAt.getTime() > STALE_MS,
    performance: await performance(names),
    summary: s
      ? {
          text: s.text,
          model: s.model,
          generatedAt: new Date(s.generatedAt).toISOString(),
          stale: new Date(s.forTrainedAt).getTime() !== doc.trainedAt.getTime(),
        }
      : null,
  };
}

export async function saveSummary(text: string, model: string) {
  const doc = await loadDoc();
  if (!doc) return;
  await RecModel.updateOne(
    { key: "current" },
    { $set: { summary: { text, model, generatedAt: new Date(), forTrainedAt: doc.trainedAt } } },
  );
}