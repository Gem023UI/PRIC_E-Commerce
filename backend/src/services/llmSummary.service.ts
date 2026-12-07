import { env } from "../config/env";
import { HttpError } from "../utils/httpError";
import { logger } from "../utils/logger";
import type { TrainedInsights } from "./recommendation.service";

export const llmConfigured = () => !!env.ANTHROPIC_API_KEY;

const SYSTEM =
  "You write short plain-English summaries for the admin of a Philippine cooperative's online shop. " +
  "You are given statistics produced by a machine-learning product recommender. In 150 words or fewer, " +
  "describe the main buying patterns, which products are bought together, the customer segments, how the " +
  "recommender performs against a best-sellers baseline, and one practical suggestion. Use only the numbers " +
  "provided and never invent figures. If the data is limited, say so plainly. No headings or bullet points.";

/** Aggregate numbers only: no customer or order details leave the server. */
export function summaryFacts(d: TrainedInsights) {
  const name = new Map(d.products.map((p) => [p.id, p.name]));
  const nm = (id: number) => name.get(id) ?? `Product #${id}`;
  return {
    dataQuality: d.dataQuality,
    windowDays: d.windowDays,
    kpis: d.kpis,
    blendWeights: d.params,
    weightsChosenBy: d.paramsSource,
    backtest: d.evaluation,
    similarityVsCoPurchase: d.correlation.contentVsLift,
    frequentlyBoughtTogether: d.rules.slice(0, 6).map((r) => ({
      products: [nm(r.a), nm(r.b)],
      orders: r.count,
      lift: r.lift,
    })),
    segments: d.segments?.segments.map((s) => ({
      label: s.label,
      share: s.share,
      avgOrders: s.avgOrders,
      avgSpendPHP: s.avgSpend,
      avgDaysSinceLastOrder: s.avgRecencyDays,
      topProducts: s.topProducts.map((t) => nm(t.id)),
    })),
    recommendationClickRate: d.performance.totals,
  };
}

export async function writeSummary(facts: unknown): Promise<{ text: string; model: string }> {
  if (!env.ANTHROPIC_API_KEY) {
    throw new HttpError(503, "Summaries aren't set up. Add ANTHROPIC_API_KEY to the backend .env.", "llm_disabled");
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: env.LLM_MODEL,
        max_tokens: 500,
        system: SYSTEM,
        messages: [{ role: "user", content: JSON.stringify(facts) }],
      }),
    });
    if (!res.ok) {
      logger.warn({ status: res.status }, "Summary request was rejected");
      throw new HttpError(502, "The summary service didn't accept the request. Check the API key and model.", "llm_failed");
    }
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = (data.content ?? [])
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("")
      .trim();
    if (!text) throw new HttpError(502, "The summary service returned nothing. Try again.", "llm_empty");
    return { text, model: env.LLM_MODEL };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    logger.warn({ err }, "Summary request failed");
    throw new HttpError(502, "We couldn't reach the summary service. Try again later.", "llm_failed");
  } finally {
    clearTimeout(timer);
  }
}