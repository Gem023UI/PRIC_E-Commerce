import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { isValidObjectId, type Types } from "mongoose";
import { MAX_LINE_QUANTITY, SHIPPING_FEE } from "../config/catalog";
import { env } from "../config/env";
import { GuestOtp } from "../database/models/guestOtp.model";
import {
  ORDER_STATUS_PRIORITY,
  Order,
  type OrderRecord,
  type OrderStatus,
} from "../database/models/order.model";
import { Product } from "../database/models/product.model";
import {
  GUEST_COOKIE,
  GUEST_TTL_S,
  guestCookieOptions,
  readVerifiedSession,
} from "../middlewares/guestAuth.middleware";
import { claimCoupon, previewCoupon, publicCoupon, releaseClaim } from "../services/coupons.service";
import { sendOrderConfirmation, sendOrderOtpEmail } from "../services/orderMail.service";
import { recordOrderMovements, releaseStock, reserveStock } from "../services/products.service";
import { HttpError } from "../utils/httpError";
import { logger } from "../utils/logger";
import { generateTrackingCode, trackingUrl } from "../utils/trackingCode";
import { ProductFeedback } from "../database/models/feedback.model";
import type { CouponCheckInput, CreateOrderInput } from "../validators/order.validator";
import { maskName } from "../services/feedback.service";
import { etaFor, publicRoute, type StoredRoute } from "../services/tracking.service";
import { getOrderAnalytics } from "../services/orderAnalytics.service";
import { RiderFeedback } from "../database/models/riderFeedback.model";
import { User } from "../database/models/user.model";
import { unreadFor } from "../services/chat.service";

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;

const hashCode = (email: string, code: string) =>
  createHmac("sha256", env.JWT_SECRET).update(`guest-otp:${email}:${code}`).digest("hex");

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/* ---------------- Email verification ---------------- */

export const sendOtp: RequestHandler = async (req, res) => {
  const { email } = req.body as { email: string };

  const recent = await GuestOtp.exists({
    email,
    createdAt: { $gt: new Date(Date.now() - RESEND_MS) },
  });
  if (recent) {
    res.status(429).json({ message: "Please wait a moment before requesting another code." });
    return;
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await GuestOtp.deleteMany({ email });
  const doc = await GuestOtp.create({
    email,
    codeHash: hashCode(email, code),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  try {
    await sendOrderOtpEmail(email, code);
  } catch (err) {
    logger.error({ err }, "Failed to send order OTP email");
    await GuestOtp.deleteOne({ _id: doc._id });
    res.status(502).json({ message: "We couldn't send the verification code. Please try again." });
    return;
  }

  res.json({ message: "Verification code sent." });
};

export const verifyOtp: RequestHandler = async (req, res) => {
  const { email, code } = req.body as { email: string; code: string };

  // Atomic attempt counter: concurrent guesses can't exceed MAX_ATTEMPTS.
  const doc = await GuestOtp.findOneAndUpdate(
    { email, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { new: true },
  );
  if (!doc) {
    res
      .status(400)
      .json({ message: "This code has expired or is no longer valid. Request a new one." });
    return;
  }

  if (!safeEqual(doc.codeHash, hashCode(email, code))) {
    const left = MAX_ATTEMPTS - doc.attempts;
    res.status(400).json({
      message:
        left > 0
          ? `Incorrect code. ${left} attempt${left === 1 ? "" : "s"} left.`
          : "Too many incorrect attempts. Request a new code.",
    });
    return;
  }

  await GuestOtp.deleteMany({ email });

  const token = jwt.sign({ purpose: "guest-email", email }, env.JWT_SECRET, {
    expiresIn: GUEST_TTL_S,
  });
  res.cookie(GUEST_COOKIE, token, { ...guestCookieOptions, maxAge: GUEST_TTL_S * 1000 });
  res.json({ email });
};

/** Which email (if any) this browser has already verified: a login session or a guest cookie. */
export const getSession: RequestHandler = async (req, res) => {
  const verified = await readVerifiedSession(req);
  res.json({ email: verified?.email ?? null, source: verified?.source ?? null });
};

export const clearSession: RequestHandler = (_req, res) => {
  res.clearCookie(GUEST_COOKIE, guestCookieOptions);
  res.json({ ok: true });
};

/* ---------------- Orders ---------------- */

function toPublic(
  o: OrderRecord,
  reviewedProductIds: number[] = [],
  rider: { name: string | null; reviewed: boolean } = { name: null, reviewed: false },
) {
  return {
    id: String(o._id),
    trackingCode: o.trackingCode,
    trackingUrl: trackingUrl(o.trackingCode),
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    fullName: o.fullName,
    email: o.email,
    phone: o.phone,
    address: {
      street: o.address.street,
      barangay: o.address.barangay,
      city: o.address.city,
      province: o.address.province,
      postalCode: o.address.postalCode,
      landmark: o.address.landmark,
      lat: o.address.lat,
      lng: o.address.lng,
    },
    items: o.items.map((i) => ({
      productId: i.productId,
      name: i.name,
      price: i.price,
      image: i.image ?? "",
      quantity: i.quantity,
    })),
    itemCount: o.itemCount,
    subtotal: o.subtotal,
    shippingFee: o.shippingFee,
    discountTotal: o.discountTotal ?? 0,
    couponCode: o.couponCode ?? "",
    total: o.total,
    notes: o.notes,
    createdAt: o.createdAt,
    reviewedProductIds,
    riderName: rider.name,
    riderReviewed: rider.reviewed,
  };
}

async function insertWithUniqueCode(data: Record<string, unknown>) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await Order.create({ ...data, trackingCode: generateTrackingCode() });
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err; // only retry code collisions
    }
  }
  throw new HttpError(500, "Could not generate a tracking code. Please try again.");
}

type PricedItem = { productId: number; name: string; price: number; image: string; quantity: number };

/** Merges duplicate lines and prices everything from the live product catalog. Null if anything is unavailable. */
async function priceItems(input: { productId: number; quantity: number }[]): Promise<PricedItem[] | null> {
  const lines = new Map<number, number>();
  for (const it of input) {
    lines.set(
      it.productId,
      Math.min((lines.get(it.productId) ?? 0) + it.quantity, MAX_LINE_QUANTITY),
    );
  }

  const found = (await Product.find({
    productId: { $in: [...lines.keys()] },
    deletedAt: null,
    published: true,
  })
    .select("productId name price image")
    .lean()) as unknown as { productId: number; name: string; price: number; image: string }[];
  const byId = new Map(found.map((p) => [p.productId, p]));

  const items: PricedItem[] = [];
  for (const [productId, quantity] of lines) {
    const product = byId.get(productId);
    if (!product) return null;
    items.push({ productId, name: product.name, price: product.price, image: product.image, quantity });
  }
  return items;
}

const UNAVAILABLE = "One or more items are no longer available.";

/** Cart page: checks a coupon against the live subtotal. Nothing is consumed. */
export const checkCoupon: RequestHandler = async (req, res) => {
  const { code, items: raw } = req.body as CouponCheckInput;

  const items = await priceItems(raw);
  if (!items) {
    res.status(400).json({ message: UNAVAILABLE, errors: { items: UNAVAILABLE } });
    return;
  }
  const subtotal = round2(items.reduce((s, i) => s + i.price * i.quantity, 0));

  const check = await previewCoupon(code, subtotal);
  if (!check.ok) {
    res.status(400).json({ message: check.message, code: "invalid_coupon", errors: { code: check.message } });
    return;
  }
  res.json({ coupon: publicCoupon(check.coupon), discount: check.discount, subtotal });
};

export const createOrder: RequestHandler = async (req, res) => {
  const body = req.body as CreateOrderInput;

  // The email on the order must be the one this browser verified.
  if (res.locals.guestEmail !== body.email) {
    res
      .status(401)
      .json({ message: "Verify your email before placing the order.", code: "GUEST_UNVERIFIED" });
    return;
  }

  const items = await priceItems(body.items);
  if (!items) {
    res.status(400).json({ message: UNAVAILABLE, errors: { items: UNAVAILABLE } });
    return;
  }

  // Reserve stock first so two shoppers can't both buy the last unit.
  const reservation = await reserveStock(items);
  if (!reservation.ok) {
    res.status(409).json({
      message: reservation.message,
      code: "insufficient_stock",
      errors: { items: reservation.message },
    });
    return;
  }

  const itemCount = items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = round2(items.reduce((s, i) => s + i.price * i.quantity, 0));

  // Re-validate the coupon server-side and take one use atomically.
  let coupon: { id: Types.ObjectId; code: string; type: string; value: number; discount: number } | null = null;
  if (body.couponCode) {
    const claim = await claimCoupon(body.couponCode, subtotal);
    if (!claim.ok) {
      await releaseStock(reservation.reserved);
      res.status(400).json({
        message: claim.message,
        code: "invalid_coupon",
        errors: { couponCode: claim.message },
      });
      return;
    }
    coupon = {
      id: claim.coupon._id,
      code: claim.coupon.code,
      type: claim.coupon.type,
      value: claim.coupon.value,
      discount: claim.discount,
    };
  }

  const discount = coupon?.discount ?? 0;
  const total = round2(subtotal - discount + SHIPPING_FEE);

  let doc: Awaited<ReturnType<typeof insertWithUniqueCode>>;
  try {
    doc = await insertWithUniqueCode({
      email: body.email,
      fullName: body.fullName,
      phone: body.phone,
      address: {
        ...body.address,
        postalCode: body.address.postalCode ?? "",
        landmark: body.address.landmark ?? "",
      },
      items,
      itemCount,
      subtotal,
      shippingFee: SHIPPING_FEE,
      discountTotal: discount,
      couponId: coupon?.id ?? null,
      couponCode: coupon?.code ?? "",
      couponType: coupon?.type ?? "",
      couponValue: coupon?.value ?? 0,
      total,
      paymentMethod: body.paymentMethod,
      notes: body.notes ?? "",
      stockDeducted: true,
    });
  } catch (err) {
    // never keep stock or a coupon use for an order that wasn't saved
    await releaseStock(reservation.reserved);
    if (coupon) await releaseClaim(coupon.id);
    throw err;
  }
  const order = doc.toObject() as unknown as OrderRecord;

  try {
    await recordOrderMovements(reservation.reserved, order);
  } catch (err) {
    logger.error({ err, orderId: String(order._id) }, "Failed to record stock movements");
  }

  // The order is already saved; a mail failure must not lose it.
  try {
    await sendOrderConfirmation(order);
    await Order.updateOne({ _id: order._id }, { confirmationEmailedAt: new Date() });
  } catch (err) {
    logger.error({ err, orderId: String(order._id) }, "Failed to send order confirmation email");
  }

  res.status(201).json({ order: toPublic(order) });
};

export const listOrders: RequestHandler = async (_req, res) => {
  const email = res.locals.guestEmail as string;

  const [docs, analytics] = await Promise.all([
    Order.find({ email }).sort({ createdAt: -1 }).limit(200).lean() as unknown as Promise<OrderRecord[]>,
    getOrderAnalytics(email),
  ]);
  const orderIds = docs.map((d) => d._id);

  const reviews = (await ProductFeedback.find({ orderId: { $in: orderIds } })
    .select("orderId productId")
    .lean()) as unknown as { orderId: Types.ObjectId; productId: number }[];
  const reviewed = new Map<string, number[]>();
  for (const r of reviews) {
    const key = String(r.orderId);
    reviewed.set(key, [...(reviewed.get(key) ?? []), r.productId]);
  }

  const riderIds = [...new Set(docs.filter((d) => d.rider).map((d) => String(d.rider)))];
  const riderUsers = riderIds.length
    ? ((await User.find({ _id: { $in: riderIds } })
        .select("firstName lastName")
        .lean()) as unknown as { _id: Types.ObjectId; firstName: string; lastName?: string | null }[])
    : [];
  const riderNames = new Map(
    riderUsers.map((u) => [String(u._id), maskName(`${u.firstName} ${u.lastName ?? ""}`)]),
  );
  const riderRated = new Set(
    (
      (await RiderFeedback.find({ orderId: { $in: orderIds } })
        .select("orderId")
        .lean()) as unknown as { orderId: Types.ObjectId }[]
    ).map((r) => String(r.orderId)),
  );

  const orders = docs
    .sort(
      (a, b) =>
        ORDER_STATUS_PRIORITY[a.status as OrderStatus] -
          ORDER_STATUS_PRIORITY[b.status as OrderStatus] ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    )
    .map((o) =>
      toPublic(o, reviewed.get(String(o._id)) ?? [], {
        name: o.rider ? (riderNames.get(String(o.rider)) ?? null) : null,
        reviewed: riderRated.has(String(o._id)),
      }),
    );

  res.json({ orders, analytics });
};

type TrackedOrder = Omit<OrderRecord, "rider"> & {
  rider: { firstName: string; lastName?: string | null } | null;
};

/** Live delivery status for the shopper who owns the order. */
export const getTracking: RequestHandler = async (req, res) => {
  const email = res.locals.guestEmail as string;
  const id = String(req.params.id ?? "");
  if (!isValidObjectId(id)) throw new HttpError(404, "Order not found");

  const o = (await Order.findOne({ _id: id, email })
    .populate({ path: "rider", select: "firstName lastName" })
    .lean()) as unknown as TrackedOrder | null;
  if (!o) throw new HttpError(404, "Order not found");

  const destination = { lat: o.address.lat, lng: o.address.lng };
  if (o.status !== "on_delivery") {
    res.json({ status: o.status, live: false, destination });
    return;
  }

  const now = Date.now();
  const loc = o.riderLocation ?? null;
  const route = (o.deliveryRoute ?? null) as unknown as StoredRoute | null;
  const knownAt = typeof req.query.routeAt === "string" ? req.query.routeAt : undefined;
  const eta = loc ? etaFor(route, loc, destination, now) : null;

  res.json({
    status: o.status,
    live: true,
    destination,
    rider: o.rider ? maskName(`${o.rider.firstName} ${o.rider.lastName ?? ""}`) : null,
    location: loc
      ? { lat: loc.lat, lng: loc.lng, heading: loc.heading ?? null, at: loc.at.toISOString() }
      : null,
    stale: !loc || now - loc.at.getTime() > 30_000,
    chat: { unread: await unreadFor(o._id, "customer") },
    route: publicRoute(route, knownAt),
    eta: eta && {
      seconds: eta.seconds,
      source: eta.source,
      arriveAt: new Date(now + eta.seconds * 1000).toISOString(),
    },
  });
};