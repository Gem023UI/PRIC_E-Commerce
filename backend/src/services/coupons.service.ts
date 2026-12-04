import type { Types } from "mongoose";

import { Coupon, type CouponRecord } from "../database/models/coupon.model";
import { Order } from "../database/models/order.model";
import type { OrderDoc } from "./orderWorkFlow.service";

const round2 = (n: number) => Math.round(n * 100) / 100;
const PH_OFFSET_MS = 8 * 3_600_000;

export const normalizeCode = (s: string) => s.trim().toUpperCase();

export type CouponStatus = "active" | "inactive" | "expired" | "used_up";

export function couponStatus(c: CouponRecord, now = new Date()): CouponStatus {
  if (!c.active) return "inactive";
  if (c.expiresAt && c.expiresAt.getTime() <= now.getTime()) return "expired";
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) return "used_up";
  return "active";
}

/** Admin-facing shape. expiresOn is the expiry as a Philippine calendar date. */
export function serializeCoupon(c: CouponRecord) {
  return {
    id: String(c._id),
    code: c.code,
    description: c.description ?? "",
    type: c.type,
    value: c.value,
    minSpend: c.minSpend ?? 0,
    expiresOn: c.expiresAt ? new Date(c.expiresAt.getTime() + PH_OFFSET_MS).toISOString().slice(0, 10) : null,
    usageLimit: c.usageLimit ?? null,
    usedCount: c.usedCount ?? 0,
    active: c.active,
    status: couponStatus(c),
    createdAt: c.createdAt.toISOString(),
  };
}

export const publicCoupon = (c: CouponRecord) => ({
  code: c.code,
  type: c.type,
  value: c.value,
  description: c.description ?? "",
  minSpend: c.minSpend ?? 0,
});

/** The discount never exceeds the subtotal (shipping is not discounted). */
export function computeDiscount(c: Pick<CouponRecord, "type" | "value">, subtotal: number) {
  const raw = c.type === "percent" ? (subtotal * c.value) / 100 : c.value;
  return round2(Math.min(Math.max(raw, 0), subtotal));
}

function problem(c: CouponRecord, subtotal: number): string | null {
  const status = couponStatus(c);
  if (status === "inactive") return "This coupon is no longer active.";
  if (status === "expired") return "This coupon has expired.";
  if (status === "used_up") return "This coupon has been fully redeemed.";
  if (subtotal < (c.minSpend ?? 0)) {
    return `Spend at least PHP ${(c.minSpend ?? 0).toFixed(2)} to use this coupon.`;
  }
  return null;
}

export type CouponResult =
  | { ok: true; coupon: CouponRecord; discount: number }
  | { ok: false; message: string };

/** Read-only check, used by the cart. */
export async function previewCoupon(rawCode: string, subtotal: number): Promise<CouponResult> {
  const coupon = (await Coupon.findOne({ code: normalizeCode(rawCode) }).lean()) as unknown as CouponRecord | null;
  if (!coupon) return { ok: false, message: "That coupon code isn't valid." };
  const msg = problem(coupon, subtotal);
  if (msg) return { ok: false, message: msg };
  return { ok: true, coupon, discount: computeDiscount(coupon, subtotal) };
}

/** Atomically takes one use. Only succeeds while the coupon is still valid and has uses left. */
export async function claimCoupon(rawCode: string, subtotal: number): Promise<CouponResult> {
  const code = normalizeCode(rawCode);
  const now = new Date();
  const claimed = (await Coupon.findOneAndUpdate(
    {
      code,
      active: true,
      minSpend: { $lte: subtotal },
      $and: [
        { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
        { $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] },
      ],
    },
    { $inc: { usedCount: 1 } },
    { new: true },
  ).lean()) as unknown as CouponRecord | null;

  if (claimed) return { ok: true, coupon: claimed, discount: computeDiscount(claimed, subtotal) };

  const check = await previewCoupon(code, subtotal);
  return { ok: false, message: check.ok ? "This coupon can't be used right now." : check.message };
}

/** Gives back a claimed use (the order could not be saved). */
export async function releaseClaim(couponId: Types.ObjectId) {
  await Coupon.updateOne({ _id: couponId, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
}

/** A cancelled order doesn't consume its coupon. Safe to call twice. */
export async function releaseOrderCoupon(order: OrderDoc) {
  if (!order.couponId) return;
  const claimed = await Order.updateOne(
    { _id: order._id, couponReleased: { $ne: true } },
    { $set: { couponReleased: true } },
  );
  if (claimed.modifiedCount !== 1) return;
  await releaseClaim(order.couponId);
}