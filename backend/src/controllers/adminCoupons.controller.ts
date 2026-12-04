import type { RequestHandler } from "express";
import { isValidObjectId } from "mongoose";

import { Coupon, type CouponRecord } from "../database/models/coupon.model";
import { serializeCoupon } from "../services/coupons.service";
import { HttpError } from "../utils/httpError";
import type { CreateCouponBody, UpdateCouponBody } from "../validators/coupon.validator";
import { notifyNewCoupon } from "../services/memberMail.service";

const round2 = (n: number) => Math.round(n * 100) / 100;
const endOfDay = (s: string | null | undefined) => (s ? new Date(`${s}T23:59:59.999+08:00`) : null);

function checkValue(type: string, value: number) {
  if (type === "percent" && value > 100) {
    const msg = "A percentage can't be more than 100.";
    throw new HttpError(400, msg, "invalid_value", { value: msg });
  }
}

const duplicate = () =>
  new HttpError(409, "That code is already in use.", "duplicate_code", { code: "That code is already in use." });

async function findCoupon(rawId: unknown) {
  const id = String(rawId ?? "");
  if (!isValidObjectId(id)) throw new HttpError(404, "Coupon not found");
  const c = await Coupon.findById(id);
  if (!c) throw new HttpError(404, "Coupon not found");
  return c;
}

export const couponList: RequestHandler = async (_req, res) => {
  const rows = (await Coupon.find().sort({ createdAt: -1 }).lean()) as unknown as CouponRecord[];
  res.json({ coupons: rows.map(serializeCoupon) });
};

export const couponCreate: RequestHandler = async (req, res) => {
  const body = req.body as CreateCouponBody;
  checkValue(body.type, body.value);
  try {
    const doc = await Coupon.create({
      code: body.code,
      description: body.description ?? "",
      type: body.type,
      value: round2(body.value),
      minSpend: round2(body.minSpend ?? 0),
      expiresAt: endOfDay(body.expiresOn),
      usageLimit: body.usageLimit ?? null,
      active: body.active,
    });
    const coupon = serializeCoupon(doc.toObject() as unknown as CouponRecord);
    if (coupon.status === "active") notifyNewCoupon(coupon);
    res.status(201).json({ coupon });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw duplicate();
    throw err;
  }
};

export const couponUpdate: RequestHandler = async (req, res) => {
  const body = req.body as UpdateCouponBody;
  const c = await findCoupon(req.params.id);

  if (body.code !== undefined) c.code = body.code;
  if (body.description !== undefined) c.description = body.description;
  if (body.type !== undefined) c.type = body.type;
  if (body.value !== undefined) c.value = round2(body.value);
  if (body.minSpend !== undefined) c.minSpend = round2(body.minSpend);
  if (body.expiresOn !== undefined) c.set("expiresAt", endOfDay(body.expiresOn));
  if (body.usageLimit !== undefined) c.set("usageLimit", body.usageLimit);
  if (body.active !== undefined) c.active = body.active;
  checkValue(c.type, c.value);

  try {
    await c.save();
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw duplicate();
    throw err;
  }
  res.json({ coupon: serializeCoupon(c.toObject() as unknown as CouponRecord) });
};

/** Orders keep their own coupon snapshot, so deleting is safe. */
export const couponDelete: RequestHandler = async (req, res) => {
  const c = await findCoupon(req.params.id);
  await c.deleteOne();
  res.json({ ok: true });
};