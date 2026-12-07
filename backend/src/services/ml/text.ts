const STOP = new Set([
  "a", "an", "the", "and", "or", "of", "with", "for", "in", "to", "is", "are", "be", "by", "as", "on",
  "its", "it", "this", "that", "from", "into", "made", "which", "offering", "delivering",
]);

const stem = (t: string) =>
  t.length > 4 && t.endsWith("ies")
    ? `${t.slice(0, -3)}y`
    : t.length > 3 && t.endsWith("s") && !t.endsWith("ss")
      ? t.slice(0, -1)
      : t;

export function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

/** TF-IDF vectors (smoothed idf, L2-normalised), one per document. */
export function tfidf(docs: string[][]): number[][] {
  const vocab = new Map<string, number>();
  for (const d of docs) for (const t of d) if (!vocab.has(t)) vocab.set(t, vocab.size);

  const n = docs.length;
  const df = new Array<number>(vocab.size).fill(0);
  for (const d of docs) for (const t of new Set(d)) df[vocab.get(t)!] = (df[vocab.get(t)!] ?? 0) + 1;

  return docs.map((d) => {
    const v = new Array<number>(vocab.size).fill(0);
    for (const t of d) v[vocab.get(t)!] = (v[vocab.get(t)!] ?? 0) + 1;
    for (let i = 0; i < v.length; i++) {
      if (v[i]! > 0) v[i] = (1 + Math.log(v[i]!)) * (Math.log((1 + n) / (1 + df[i]!)) + 1);
    }
    const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    return norm > 0 ? v.map((x) => x / norm) : v;
  });
}