import type { RequestHandler } from "express";

import { recommendFor, recordClick } from "../services/recommendation.service";
import { logger } from "../utils/logger";

export const getRecommendations: RequestHandler = async (_req, res) => {
  const email = res.locals.guestEmail as string;
  try {
    res.json(await recommendFor(email));
  } catch (err) {
    // Recommendations are a nice-to-have: never break the orders page.
    logger.error({ err }, "Could not build recommendations");
    res.json({ recommendations: [], source: "popularity", trainedAt: null });
  }
};

export const clickRecommendation: RequestHandler = async (req, res) => {
  await recordClick((req.body as { productId: number }).productId);
  res.json({ ok: true });
};