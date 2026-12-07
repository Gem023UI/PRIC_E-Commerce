export type Params = { content: number; collab: number; assoc: number; pop: number; novelty: number };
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

export type CorrStat = { pearson: number | null; spearman: number | null; pairs: number; label: string };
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
export type Performance = {
  days: number;
  totals: { shown: number; clicked: number; ctr: number };
  perProduct: { id: number; name: string; shown: number; clicked: number; ctr: number }[];
};

export type InsightsData =
  | { trained: false; llmEnabled: boolean; performance: Performance }
  | {
      trained: true;
      llmEnabled: boolean;
      trainedAt: string;
      durationMs: number;
      windowDays: number;
      stale: boolean;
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
      segments: { k: number; silhouette: number; segments: Segment[] } | null;
      dataQuality: "ok" | "limited";
      performance: Performance;
      summary: { text: string; model: string; generatedAt: string; stale: boolean } | null;
    };