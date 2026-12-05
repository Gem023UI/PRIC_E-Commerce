import type { RequestHandler } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";

import { ProductFeedback } from "../database/models/feedback.model";
import { User } from "../database/models/user.model";
import { adminFeedbackShape, listAdminFeedback, productNameOf } from "../services/feedback.service";
import { HttpError } from "../utils/httpError";
import { parseQuery } from "../utils/parseQuery";
import type { FeedbackHiddenBody } from "../validators/feedback.validator";

const listQuery = z.object({
  status: z.enum(["all", "visible", "hidden"]).default("all"),
  productId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export const feedbackList: RequestHandler = async (req, res) => {
  res.json(await listAdminFeedback(parseQuery(listQuery, req.query)));
};

export const feedbackHide: RequestHandler = async (req, res) => {
  const id = String(req.params.id ?? "");
  if (!isValidObjectId(id)) throw new HttpError(404, "Feedback not found");
  const { hidden } = req.body as FeedbackHiddenBody;

  const f = await ProductFeedback.findById(id);
  if (!f) throw new HttpError(404, "Feedback not found");

  const u = await User.findById(req.auth!.userId).select("firstName lastName");
  f.hidden = hidden;
  f.hiddenBy = hidden ? (u ? `${u.firstName} ${u.lastName ?? ""}`.trim() : "Admin") : "";
  f.set("hiddenAt", hidden ? new Date() : null);
  await f.save();

  res.json({
    feedback: adminFeedbackShape(
      f.toObject() as unknown as Parameters<typeof adminFeedbackShape>[0],
      await productNameOf(f.productId),
    ),
  });
};