import type { RequestHandler } from "express";
import { isValidObjectId } from "mongoose";

import { Order, type OrderRecord } from "../database/models/order.model";
import { ProductFeedback } from "../database/models/feedback.model";
import { signUpload, uploadsConfigured } from "../services/cloudinary.service";
import { maskName } from "../services/feedback.service";
import { HttpError } from "../utils/httpError";
import type { CreateFeedbackInput } from "../validators/feedback.validator";
import { RiderFeedback } from "../database/models/riderFeedback.model";
import type { RiderFeedbackInput } from "../validators/feedback.validator";

/** Signed upload for review photos (the browser sends the file straight to Cloudinary). */
export const signFeedbackUpload: RequestHandler = (_req, res) => {
  if (!uploadsConfigured()) {
    throw new HttpError(503, "Photo uploads aren't available right now.", "uploads_disabled");
  }
  res.json(signUpload("pric/feedback"));
};

export const createFeedback: RequestHandler = async (req, res) => {
  const email = res.locals.guestEmail as string;
  const orderId = String(req.params.id ?? "");
  if (!isValidObjectId(orderId)) throw new HttpError(404, "Order not found");
  const body = req.body as CreateFeedbackInput;

  const order = (await Order.findOne({ _id: orderId, email }).lean()) as unknown as OrderRecord | null;
  if (!order) throw new HttpError(404, "Order not found");

  if (order.status !== "completed") {
    throw new HttpError(409, "You can leave feedback once your order has been delivered.", "not_completed");
  }
  if (!order.items.some((i) => i.productId === body.productId)) {
    const msg = "That product isn't in this order.";
    throw new HttpError(400, msg, "not_in_order", { productId: msg });
  }

  try {
    const doc = await ProductFeedback.create({
      productId: body.productId,
      orderId: order._id,
      email,
      authorName: maskName(order.fullName),
      rating: body.rating,
      comment: body.comment ?? "",
      images: body.images,
    });
    res.status(201).json({
      feedback: { id: String(doc._id), rating: doc.rating, comment: doc.comment, images: doc.images },
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw new HttpError(409, "You've already reviewed this product for this order.", "already_reviewed");
    }
    throw err;
  }
};

/** The shopper rates the rider after delivery: one rating per order. */
export const createRiderFeedback: RequestHandler = async (req, res) => {
  const email = res.locals.guestEmail as string;
  const orderId = String(req.params.id ?? "");
  if (!isValidObjectId(orderId)) throw new HttpError(404, "Order not found");
  const body = req.body as RiderFeedbackInput;

  const order = (await Order.findOne({ _id: orderId, email }).lean()) as unknown as OrderRecord | null;
  if (!order) throw new HttpError(404, "Order not found");

  if (order.status !== "completed") {
    throw new HttpError(409, "You can rate your rider once your order has been delivered.", "not_completed");
  }
  if (!order.rider) {
    throw new HttpError(400, "This order didn't have an assigned rider.", "no_rider");
  }

  try {
    await RiderFeedback.create({
      orderId: order._id,
      riderId: order.rider,
      email,
      authorName: maskName(order.fullName),
      rating: body.rating,
      comment: body.comment ?? "",
    });
    res.status(201).json({ ok: true });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw new HttpError(409, "You've already rated the rider for this order.", "already_reviewed");
    }
    throw err;
  }
};