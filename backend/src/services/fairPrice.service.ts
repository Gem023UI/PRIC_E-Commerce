export type DtiReferenceRecord = {
  name: string;
  brand?: string | null;
  size?: string | null;
  srp: number;
  sourceName: string;
  sourceUrl?: string | null;
  asOf?: Date | null;
};

export type DtiReferenceDto = {
  name: string;
  brand: string;
  size: string;
  srp: number;
  sourceName: string;
  sourceUrl: string;
  asOf: string | null;
};

export type FairPrice = {
  /** Average DTI SRP of the comparable products. */
  average: number;
  /** How many comparable products the average is based on. */
  count: number;
  /** Whole-number % the PRIC price is below the average; null when it isn't cheaper. */
  percentCheaper: number | null;
  references: DtiReferenceDto[];
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function serializeReferences(refs?: DtiReferenceRecord[] | null): DtiReferenceDto[] {
  return (refs ?? []).map((r) => ({
    name: r.name,
    brand: r.brand ?? "",
    size: r.size ?? "",
    srp: r.srp,
    sourceName: r.sourceName,
    sourceUrl: r.sourceUrl ?? "",
    asOf: r.asOf ? new Date(r.asOf).toISOString() : null,
  }));
}

/** Null when the product has no usable comparable items. */
export function buildFairPrice(price: number, refs?: DtiReferenceRecord[] | null): FairPrice | null {
  const usable = (refs ?? []).filter((r) => Number.isFinite(r.srp) && r.srp > 0);
  if (usable.length === 0) return null;

  const average = round2(usable.reduce((sum, r) => sum + r.srp, 0) / usable.length);
  const pct = Math.round(((average - price) / average) * 100);

  return {
    average,
    count: usable.length,
    percentCheaper: pct >= 1 ? pct : null,
    references: serializeReferences(usable),
  };
}