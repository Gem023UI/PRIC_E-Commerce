export const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

export function dot(a: number[], b: number[]) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}

export function cosine(a: number[], b: number[]) {
  const na = Math.sqrt(dot(a, a));
  const nb = Math.sqrt(dot(b, b));
  return na === 0 || nb === 0 ? 0 : dot(a, b) / (na * nb);
}

/** Small seeded random generator, so training is repeatable. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sqdist = (a: number[], b: number[]) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i]! - b[i]!) ** 2;
  return s;
};

/** Z-scores each column; constant columns become 0. */
export function standardize(rows: number[][]): number[][] {
  const d = rows[0]?.length ?? 0;
  const mu = new Array<number>(d).fill(0);
  const sd = new Array<number>(d).fill(0);
  for (const r of rows) for (let j = 0; j < d; j++) mu[j] = (mu[j] ?? 0) + r[j]! / rows.length;
  for (const r of rows) for (let j = 0; j < d; j++) sd[j] = (sd[j] ?? 0) + (r[j]! - mu[j]!) ** 2 / rows.length;
  return rows.map((r) =>
    r.map((v, j) => {
      const s = Math.sqrt(sd[j]!);
      return s > 1e-9 ? (v - mu[j]!) / s : 0;
    }),
  );
}

export function kmeans(points: number[][], k: number, rng: () => number, maxIter = 60) {
  const n = points.length;
  const d = points[0]!.length;

  // k-means++ initialisation
  const centroids: number[][] = [points[Math.floor(rng() * n)]!.slice()];
  while (centroids.length < k) {
    const dist = points.map((p) => Math.min(...centroids.map((c) => sqdist(p, c))));
    const total = dist.reduce((a, b) => a + b, 0);
    if (total === 0) {
      centroids.push(points[Math.floor(rng() * n)]!.slice());
      continue;
    }
    let r = rng() * total;
    let pick = n - 1;
    for (let i = 0; i < n; i++) {
      r -= dist[i]!;
      if (r <= 0) {
        pick = i;
        break;
      }
    }
    centroids.push(points[pick]!.slice());
  }

  const labels = new Array<number>(n).fill(0);
  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const dd = sqdist(points[i]!, centroids[c]!);
        if (dd < bestD) {
          bestD = dd;
          best = c;
        }
      }
      if (labels[i] !== best) {
        labels[i] = best;
        changed = true;
      }
    }
    const sums = Array.from({ length: k }, () => new Array<number>(d).fill(0));
    const counts = new Array<number>(k).fill(0);
    for (let i = 0; i < n; i++) {
      const c = labels[i]!;
      counts[c] = (counts[c] ?? 0) + 1;
      for (let j = 0; j < d; j++) sums[c]![j] = sums[c]![j]! + points[i]![j]!;
    }
    for (let c = 0; c < k; c++) {
      if (counts[c]! > 0) centroids[c] = sums[c]!.map((x) => x / counts[c]!);
    }
    if (!changed && iter > 0) break;
  }

  let inertia = 0;
  for (let i = 0; i < n; i++) inertia += sqdist(points[i]!, centroids[labels[i]!]!);
  return { centroids, labels, inertia };
}

/** Average silhouette (-1 to 1): how well separated the clusters are. Large inputs are sampled. */
export function silhouette(points: number[][], labels: number[], k: number): number {
  const step = Math.max(1, Math.ceil(points.length / 1500));
  const sample: number[] = [];
  for (let i = 0; i < points.length; i += step) sample.push(i);

  const sizes = new Array<number>(k).fill(0);
  for (const i of sample) sizes[labels[i]!] = (sizes[labels[i]!] ?? 0) + 1;

  let total = 0;
  let count = 0;
  for (const i of sample) {
    const own = labels[i]!;
    if (sizes[own]! < 2) continue;
    const sums = new Array<number>(k).fill(0);
    for (const j of sample) {
      if (j === i) continue;
      const l = labels[j]!;
      sums[l] = (sums[l] ?? 0) + Math.sqrt(sqdist(points[i]!, points[j]!));
    }
    const a = sums[own]! / (sizes[own]! - 1);
    let b = Infinity;
    for (let c = 0; c < k; c++) {
      if (c === own || sizes[c] === 0) continue;
      b = Math.min(b, sums[c]! / sizes[c]!);
    }
    if (!Number.isFinite(b)) continue;
    total += (b - a) / Math.max(a, b, 1e-9);
    count++;
  }
  return count ? total / count : 0;
}

export function pearson(x: number[], y: number[]): number | null {
  const n = x.length;
  if (n < 3) return null;
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i]! - mx;
    const dy = y[i]! - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxx === 0 || syy === 0 ? null : sxy / Math.sqrt(sxx * syy);
}

function ranks(v: number[]): number[] {
  const order = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(v.length).fill(0);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]![0] === order[i]![0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[order[k]![1]] = avg;
    i = j + 1;
  }
  return r;
}

export const spearman = (x: number[], y: number[]) => pearson(ranks(x), ranks(y));