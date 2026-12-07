import { Schema, model } from "mongoose";

/** The trained recommender: one document, replaced on every training run. */
const recModelSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    trainedAt: { type: Date, required: true },
    durationMs: { type: Number, default: 0 },
    windowDays: { type: Number, default: 180 },
    /** What scoring needs: product ids, similarity matrices, popularity and blend parameters. */
    model: { type: Schema.Types.Mixed, required: true },
    /** What the admin page shows: counts, backtest, rules, segments. */
    report: { type: Schema.Types.Mixed, required: true },
    /** Optional LLM-written wording of the report. */
    summary: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

export const RecModel = model("RecModel", recModelSchema, "RecModels");

/** Shown and clicked counters per product per day (Philippine date). */
const recStatSchema = new Schema({
  productId: { type: Number, required: true },
  day: { type: String, required: true },
  shown: { type: Number, default: 0 },
  clicked: { type: Number, default: 0 },
});
recStatSchema.index({ productId: 1, day: 1 }, { unique: true });
recStatSchema.index({ day: 1 });

export const RecStat = model("RecStat", recStatSchema, "RecStats");