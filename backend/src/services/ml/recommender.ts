import { cosine, kmeans, mean, mulberry32, pearson, silhouette, spearman, standardize } from "./math";
import { tfidf, tokens } from "./text";

const DAY = 86_400_000;
const POP_HALF_LIFE_DAYS = 30;
const PROFILE_HALF_LIFE_DAYS = 90;
const MIN_PAIR = 2; // a pair must appear in this many orders to count as a rule
const LIFT_CAP = 4;
const MIN_EVAL_CUSTOMERS = 10;
const MIN_SEGMENT_CUSTOMERS = 8;

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const decay = (ageMs: number, halfLifeDays: number) =>
  Math.exp((-Math.LN2 * Math.max(0, ageMs)) / (halfLifeDays * DAY));
const matrix = (n: number, f: (i: number, j: number) => number) =>
  Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => f(i, j)));

/* ----------------------------------- types ----------------------------------- */

export type Basket = { at: number; items: Map<number, number>; value: number };
export type CustomerData = { orders: Basket[] }; // orders sorted oldest first
export type ProductInfo = { id: number; name: string; text: string; price: number };
export type Weights = { content: number; collab: number; assoc: number; pop: number };
/** Blend weights plus the "novelty" multiplier applied to products a customer already buys. */
export type Params = Weights & { novelty: number };
export type Source = "assoc" | "collab" | "content" | "pop";

export type ScoreCore = {
  ids: number[];
  content: number[][];
  collab: number[][];
  assoc: number[][];
  pop: number[];
};
export type Core = ScoreCore & {
  lift: number[][];
  counts: number[];
  pairCounts: number[][];
  totalOrders: number;
};
type Parts = { content: number[]; collab: number[]; assoc: number[]; pop: number[] };

/* ------------------------------------ model ------------------------------------ */

export function buildCore(customers: CustomerData[], products: ProductInfo[], now: number): Core {
  const n = products.length;
  const ids = products.map((p) => p.id);
  const index = new Map(ids.map((id, i) => [id, i]));

  // 1. Content similarity: TF-IDF of the product text plus a price-band token.
  const prices = products.map((p) => p.price).sort((a, b) => a - b);
  const q1 = prices[Math.floor(n / 3)] ?? 0;
  const q2 = prices[Math.floor((2 * n) / 3)] ?? 0;
  const docs = products.map((p) => [
    ...tokens(p.text),
    p.price <= q1 ? "pricelow" : p.price <= q2 ? "pricemid" : "pricehigh",
  ]);
  const vecs = tfidf(docs);
  const content = matrix(n, (i, j) => (i === j ? 1 : cosine(vecs[i]!, vecs[j]!)));

  // 2. Item-based collaborative filtering: cosine over the customer-by-product matrix.
  const C = customers.length;
  const itemVec = Array.from({ length: n }, () => new Array<number>(C).fill(0));
  customers.forEach((c, ci) => {
    const qty = new Map<number, number>();
    for (const o of c.orders) for (const [pid, q] of o.items) qty.set(pid, (qty.get(pid) ?? 0) + q);
    for (const [pid, q] of qty) {
      const i = index.get(pid);
      if (i !== undefined) itemVec[i]![ci] = Math.log(1 + q);
    }
  });
  const collab = matrix(n, (i, j) => (i === j ? 1 : cosine(itemVec[i]!, itemVec[j]!)));

  // 3. Co-purchase counts per order, plus recency-weighted popularity.
  const counts = new Array<number>(n).fill(0);
  const pairCounts = matrix(n, () => 0);
  const popRaw = new Array<number>(n).fill(0);
  let totalOrders = 0;
  for (const c of customers) {
    for (const o of c.orders) {
      totalOrders++;
      const d = decay(now - o.at, POP_HALF_LIFE_DAYS);
      const present: number[] = [];
      for (const [pid, q] of o.items) {
        const i = index.get(pid);
        if (i === undefined) continue;
        present.push(i);
        counts[i] = (counts[i] ?? 0) + 1;
        popRaw[i] = (popRaw[i] ?? 0) + d * Math.log(1 + q);
      }
      for (let a = 0; a < present.length; a++) {
        for (let b = a + 1; b < present.length; b++) {
          const i = present[a]!;
          const j = present[b]!;
          pairCounts[i]![j] = pairCounts[i]![j]! + 1;
          pairCounts[j]![i] = pairCounts[j]![i]! + 1;
        }
      }
    }
  }

  // lift = P(A and B) / (P(A) * P(B)); 1 means "no more often together than by chance".
  const lift = matrix(n, (i, j) => {
    const ab = pairCounts[i]![j]!;
    return i === j || ab === 0 ? 0 : (ab * totalOrders) / (counts[i]! * counts[j]!);
  });
  const assoc = matrix(n, (i, j) =>
    pairCounts[i]![j]! >= MIN_PAIR ? Math.min(lift[i]![j]!, LIFT_CAP) / LIFT_CAP : 0,
  );
  const maxPop = Math.max(0, ...popRaw);
  const pop = popRaw.map((x) => (maxPop > 0 ? x / maxPop : 0));

  return { ids, content, collab, assoc, pop, lift, counts, pairCounts, totalOrders };
}

/** How strongly a customer's own orders point at each product (0 to 1, recent orders count more). */
export function profileOf(orders: Basket[], ids: number[], now: number): number[] {
  const index = new Map(ids.map((id, i) => [id, i]));
  const w = new Array<number>(ids.length).fill(0);
  for (const o of orders) {
    const d = decay(now - o.at, PROFILE_HALF_LIFE_DAYS);
    for (const [pid, q] of o.items) {
      const i = index.get(pid);
      if (i !== undefined) w[i] = (w[i] ?? 0) + Math.log(1 + q) * d;
    }
  }
  const max = Math.max(0, ...w);
  return max > 0 ? w.map((x) => x / max) : w;
}

function scale(a: number[]): number[] {
  const lo = Math.min(...a);
  const hi = Math.max(...a);
  return hi - lo > 1e-9 ? a.map((x) => (x - lo) / (hi - lo)) : a.map(() => 0);
}

export function scoreItems(core: ScoreCore, p: Params, profile: number[]) {
  const n = core.ids.length;
  const total = profile.reduce((a, b) => a + b, 0);
  const raw: Parts = {
    content: new Array<number>(n).fill(0),
    collab: new Array<number>(n).fill(0),
    assoc: new Array<number>(n).fill(0),
    pop: core.pop,
  };

  for (let j = 0; j < n; j++) {
    const denom = total - (profile[j] ?? 0);
    if (denom <= 1e-9) continue;
    let c = 0;
    let k = 0;
    let a = 0;
    for (let i = 0; i < n; i++) {
      const wi = profile[i] ?? 0;
      if (wi === 0 || i === j) continue;
      c += wi * core.content[i]![j]!;
      k += wi * core.collab[i]![j]!;
      a += wi * core.assoc[i]![j]!;
    }
    raw.content[j] = c / denom;
    raw.collab[j] = k / denom;
    raw.assoc[j] = a / denom;
  }

  // Put every signal on a 0..1 scale so the blend weights are comparable.
  const part: Parts = {
    content: scale(raw.content),
    collab: scale(raw.collab),
    assoc: scale(raw.assoc),
    pop: scale(raw.pop),
  };
  const score = part.content.map((_, j) => {
    const s = p.content * part.content[j]! + p.collab * part.collab[j]! + p.assoc * part.assoc[j]! + p.pop * part.pop[j]!;
    return (profile[j] ?? 0) > 0 ? s * p.novelty : s;
  });
  return { score, part };
}

export function rank(scores: number[], allowed: (j: number) => boolean): number[] {
  return scores
    .map((s, j) => [s, j] as const)
    .filter(([, j]) => allowed(j))
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .map(([, j]) => j);
}

/** Which signal drove a recommendation, and which of the customer's products it points back to. */
export function explain(
  core: ScoreCore,
  p: Params,
  profile: number[],
  part: Parts,
  j: number,
): { source: Source; via: number | null } {
  const cands: { source: Source; v: number; m: number[][] | null }[] = [
    { source: "assoc", v: p.assoc * part.assoc[j]!, m: core.assoc },
    { source: "collab", v: p.collab * part.collab[j]!, m: core.collab },
    { source: "content", v: p.content * part.content[j]!, m: core.content },
    { source: "pop", v: p.pop * part.pop[j]!, m: null },
  ];
  cands.sort((x, y) => y.v - x.v);

  for (const c of cands) {
    if (c.source === "pop" || !c.m) return { source: "pop", via: null };
    let bi = -1;
    let bv = 0;
    for (let i = 0; i < core.ids.length; i++) {
      if (i === j) continue;
      const v = (profile[i] ?? 0) * c.m[i]![j]!;
      if (v > bv) {
        bv = v;
        bi = i;
      }
    }
    if (bi >= 0) return { source: c.source, via: core.ids[bi]! };
  }
  return { source: "pop", via: null };
}

/** Starting blend when there isn't enough data to backtest: more weight on content when it tracks co-purchasing. */
export function defaultParams(contentVsLift: number | null): Params {
  const c = Math.max(-1, Math.min(1, contentVsLift ?? 0));
  return { content: 0.3 + 0.15 * c, collab: 0.25, assoc: 0.2, pop: 0.25 - 0.15 * c, novelty: 0.6 };
}

/* ---------------------------------- backtest ---------------------------------- */

type Test = { history: Basket[]; target: Set<number> };
export type Hit = { hit: number; prec: number };

export type Evaluation =
  | { status: "insufficient"; eligible: number; needed: number }
  | {
      status: "ok";
      eligible: number;
      tested: number;
      tunedOn: number;
      hybrid: Hit;
      popularity: Hit;
      random: { prec: number };
      evaluationParams: Params;
      servingParams: Params;
    };

function evaluateOn(core: Core, p: Params, tests: Test[], now: number, useHistory: boolean, k = 3): Hit {
  if (tests.length === 0) return { hit: 0, prec: 0 };
  let hits = 0;
  let prec = 0;
  for (const t of tests) {
    const profile = useHistory ? profileOf(t.history, core.ids, now) : new Array<number>(core.ids.length).fill(0);
    const { score } = scoreItems(core, p, profile);
    const top = rank(score, () => true).slice(0, k);
    const h = top.filter((j) => t.target.has(core.ids[j]!)).length;
    if (h > 0) hits++;
    prec += h / k;
  }
  return { hit: hits / tests.length, prec: prec / tests.length };
}

function gridParams(): Params[] {
  const out: Params[] = [];
  for (const novelty of [0.6, 1]) {
    for (let a = 0; a <= 4; a++) {
      for (let b = 0; a + b <= 4; b++) {
        for (let c = 0; a + b + c <= 4; c++) {
          out.push({ content: a / 4, collab: b / 4, assoc: c / 4, pop: (4 - a - b - c) / 4, novelty });
        }
      }
    }
  }
  return out;
}

const l1 = (p: Params, q: Params) =>
  Math.abs(p.content - q.content) +
  Math.abs(p.collab - q.collab) +
  Math.abs(p.assoc - q.assoc) +
  Math.abs(p.pop - q.pop) +
  Math.abs(p.novelty - q.novelty);

/** Picks the blend with the best precision; ties go to the one closest to `fallback`. */
function tune(core: Core, tests: Test[], now: number, fallback: Params): Params {
  let best = fallback;
  let bestScore = -1;
  for (const p of gridParams()) {
    const r = evaluateOn(core, p, tests, now, true);
    const s = r.prec + r.hit * 0.001;
    if (s > bestScore + 1e-9 || (Math.abs(s - bestScore) <= 1e-9 && l1(p, fallback) < l1(best, fallback))) {
      best = p;
      bestScore = s;
    }
  }
  return best;
}

/**
 * Leave-last-order-out backtest. For customers with 2+ orders, the latest order is hidden from
 * training, then we check whether the top 3 recommendations appear in it. Blend parameters are
 * tuned on half of those customers and reported on the other half.
 */
export function evaluate(customers: CustomerData[], products: ProductInfo[], now: number, fallback: Params): Evaluation {
  const eligible = customers.filter((c) => c.orders.length >= 2);
  if (eligible.length < MIN_EVAL_CUSTOMERS) {
    return { status: "insufficient", eligible: eligible.length, needed: MIN_EVAL_CUSTOMERS };
  }

  const trainSet = customers.map((c) => (c.orders.length >= 2 ? { orders: c.orders.slice(0, -1) } : c));
  const core = buildCore(trainSet, products, now);
  const catalog = new Set(core.ids);

  const tests: Test[] = eligible.map((c) => ({
    history: c.orders.slice(0, -1),
    target: new Set([...c.orders[c.orders.length - 1]!.items.keys()].filter((id) => catalog.has(id))),
  }));
  const A = tests.filter((_, i) => i % 2 === 0);
  const B = tests.filter((_, i) => i % 2 === 1);

  const evaluationParams = tune(core, A, now, fallback);
  const hybrid = evaluateOn(core, evaluationParams, B, now, true);
  const popularity = evaluateOn(core, { content: 0, collab: 0, assoc: 0, pop: 1, novelty: 1 }, B, now, false);
  const random = B.reduce((s, t) => s + t.target.size / core.ids.length, 0) / B.length;
  const servingParams = tune(core, tests, now, fallback);

  const hit = (h: Hit): Hit => ({ hit: r3(h.hit), prec: r3(h.prec) });
  return {
    status: "ok",
    eligible: eligible.length,
    tested: B.length,
    tunedOn: A.length,
    hybrid: hit(hybrid),
    popularity: hit(popularity),
    random: { prec: r3(random) },
    evaluationParams,
    servingParams,
  };
}

/* ------------------------------ patterns and segments ------------------------------ */

function corrLabel(r: number | null, pairs: number): string {
  if (r === null || pairs < 5) return "Not enough product pairs yet";
  const a = Math.abs(r);
  if (a < 0.1) return "No clear relationship";
  return `${a >= 0.5 ? "Strong" : a >= 0.3 ? "Moderate" : "Weak"} ${r > 0 ? "positive" : "negative"} relationship`;
}

/** Do products that look alike also get bought together? */
export function correlations(core: Core) {
  const sim: number[] = [];
  const lifts: number[] = [];
  const collabs: number[] = [];
  const n = core.ids.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (core.pairCounts[i]![j]! < 1) continue;
      sim.push(core.content[i]![j]!);
      lifts.push(core.lift[i]![j]!);
      collabs.push(core.collab[i]![j]!);
    }
  }
  const stat = (a: number[], b: number[]) => {
    const p = pearson(a, b);
    const s = spearman(a, b);
    return {
      pearson: p === null ? null : r3(p),
      spearman: s === null ? null : r3(s),
      pairs: a.length,
      label: corrLabel(s, a.length),
    };
  };
  return { contentVsLift: stat(sim, lifts), contentVsCollab: stat(sim, collabs) };
}

export type Rule = {
  a: number;
  b: number;
  count: number;
  support: number;
  confAB: number;
  confBA: number;
  lift: number;
  content: number;
};

export function topRules(core: Core, limit = 12): Rule[] {
  const rows: Rule[] = [];
  const n = core.ids.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const c = core.pairCounts[i]![j]!;
      if (c < 1) continue;
      rows.push({
        a: core.ids[i]!,
        b: core.ids[j]!,
        count: c,
        support: r3(c / core.totalOrders),
        confAB: r3(c / core.counts[i]!),
        confBA: r3(c / core.counts[j]!),
        lift: r3(core.lift[i]![j]!),
        content: r3(core.content[i]![j]!),
      });
    }
  }
  rows.sort(
    (x, y) => Number(y.count >= MIN_PAIR) - Number(x.count >= MIN_PAIR) || y.lift - x.lift || y.count - x.count,
  );
  return rows.slice(0, limit);
}

export type Segment = {
  label: string;
  size: number;
  share: number;
  avgOrders: number;
  avgSpend: number;
  avgRecencyDays: number;
  avgBasketUnits: number;
  topProducts: { id: number; units: number }[];
};
export type SegmentResult = { k: number; silhouette: number; segments: Segment[] };

/** k-means over frequency, recency, spend, basket size and product variety (k chosen by silhouette). */
export function segmentCustomers(customers: CustomerData[], now: number, productCount: number): SegmentResult | null {
  const rows = customers
    .filter((c) => c.orders.length > 0)
    .map((c) => {
      const last = c.orders[c.orders.length - 1]!.at;
      let value = 0;
      let units = 0;
      const distinct = new Set<number>();
      const perProduct = new Map<number, number>();
      for (const o of c.orders) {
        value += o.value;
        for (const [pid, q] of o.items) {
          units += q;
          distinct.add(pid);
          perProduct.set(pid, (perProduct.get(pid) ?? 0) + q);
        }
      }
      return {
        freq: c.orders.length,
        rec: (now - last) / DAY,
        value,
        basket: units / c.orders.length,
        distinct: distinct.size,
        perProduct,
      };
    });
  if (rows.length < MIN_SEGMENT_CUSTOMERS) return null;

  const z = standardize(
    rows.map((r) => [
      Math.log1p(r.freq),
      Math.log1p(r.rec),
      Math.log1p(r.value),
      Math.log1p(r.basket),
      r.distinct / Math.max(1, productCount),
    ]),
  );

  let best: { k: number; labels: number[]; sil: number } | null = null;
  const maxK = Math.min(4, Math.floor(rows.length / 3));
  for (let k = 2; k <= maxK; k++) {
    let run: ReturnType<typeof kmeans> | null = null;
    for (let s = 1; s <= 5; s++) {
      const r = kmeans(z, k, mulberry32(1000 * k + s));
      if (!run || r.inertia < run.inertia) run = r;
    }
    if (!run) continue;
    const sil = silhouette(z, run.labels, k);
    if (!best || sil > best.sil) best = { k, labels: run.labels, sil };
  }
  if (!best) return null;
  const chosen = best;

  const g = {
    freq: mean(rows.map((r) => r.freq)),
    rec: mean(rows.map((r) => r.rec)),
    value: mean(rows.map((r) => r.value)),
  };

  const used = new Set<string>();
  const segments: Segment[] = [];
  for (let c = 0; c < chosen.k; c++) {
    const members = rows.filter((_, i) => chosen.labels[i] === c);
    if (members.length === 0) continue;
    const m = {
      freq: mean(members.map((r) => r.freq)),
      rec: mean(members.map((r) => r.rec)),
      value: mean(members.map((r) => r.value)),
      basket: mean(members.map((r) => r.basket)),
    };

    let label =
      m.rec >= 1.4 * g.rec
        ? "Lapsed buyers"
        : m.freq >= 1.4 * g.freq
          ? "Loyal regulars"
          : m.value >= 1.4 * g.value
            ? "Big spenders"
            : m.freq <= 0.8 * g.freq
              ? "Occasional buyers"
              : "Steady buyers";
    if (used.has(label)) label = `${label} (${c + 1})`;
    used.add(label);

    const units = new Map<number, number>();
    for (const r of members) for (const [pid, q] of r.perProduct) units.set(pid, (units.get(pid) ?? 0) + q);

    segments.push({
      label,
      size: members.length,
      share: r3(members.length / rows.length),
      avgOrders: Math.round(m.freq * 10) / 10,
      avgSpend: Math.round(m.value),
      avgRecencyDays: Math.round(m.rec),
      avgBasketUnits: Math.round(m.basket * 10) / 10,
      topProducts: [...units.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([id, u]) => ({ id, units: u })),
    });
  }
  segments.sort((a, b) => b.size - a.size);

  return { k: chosen.k, silhouette: r3(chosen.sil), segments };
}