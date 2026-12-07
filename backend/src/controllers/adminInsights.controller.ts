import type { RequestHandler } from "express";

import { getInsights, saveSummary, trainModel } from "../services/recommendation.service";
import { summaryFacts, writeSummary } from "../services/llmSummary.service";
import { HttpError } from "../utils/httpError";
import { logger } from "../utils/logger";

export const insights: RequestHandler = async (_req, res) => {
  res.json(await getInsights());
};

export const retrain: RequestHandler = async (_req, res) => {
  try {
    await trainModel();
  } catch (err) {
    logger.error({ err }, "Recommender training failed");
    throw new HttpError(500, "Training failed. Check the server log for details.", "training_failed");
  }
  res.json(await getInsights());
};

export const summarize: RequestHandler = async (_req, res) => {
  const data = await getInsights();
  if (!data.trained) throw new HttpError(409, "Train the model first.", "not_trained");

  const out = await writeSummary(summaryFacts(data));
  await saveSummary(out.text, out.model);
  res.json(await getInsights());
};