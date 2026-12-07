import type { Request, RequestHandler } from "express";
import { Types, isValidObjectId } from "mongoose";
import { z } from "zod";
import { Order, type OrderRecord, type OrderStatus } from "../database/models/order.model";
import { User } from "../database/models/user.model";
import { applyStatus } from "../services/orderWorkFlow.service";
import { safeEqual } from "../utils/crypto";
import { HttpError } from "../utils/httpError";
import { logger } from "../utils/logger";
import { etaFor, publicRoute, refreshRouteIfNeeded, type StoredRoute } from "../services/tracking.service";
import { signUpload, uploadsConfigured } from "../services/cloudinary.service";
import type { UpdateRiderProfileBody } from "../validators/rider.validator";
import { riderRatingSummary, riderReviewsPage } from "../services/riderFeedback.service";
import { MONGO_TZ } from "../utils/dateRange";
import { parseQuery } from "../utils/parseQuery";
import { unreadFor } from "../services/chat.service";

/*
 * Riders only ever see their own assigned orders, and never the full tracking code:
 * the customer's QR code (or the code they read out) is the proof of delivery.
 */

const ACTIVE: OrderStatus[] = ["to_ship", "on_delivery"];

const row = (o: OrderRecord) => ({
  id: String(o._id),
  ref: `#${String(o._id).slice(-6).toUpperCase()}`,
  status: o.status,
  fullName: o.fullName,
  phone: o.phone,
  itemCount: o.itemCount,
  total: o.total,
  paymentMethod: o.paymentMethod,
  paymentStatus: o.paymentStatus,
  // Cash the rider must collect at the door.
  collectAmount: o.paymentMethod === "cod" && o.paymentStatus !== "paid" ? o.total : 0,
  area: `${o.address.barangay}, ${o.address.city}`,
  assignedAt: o.riderAssignedAt ? o.riderAssignedAt.toISOString() : null,
  completedAt: o.completedAt ? o.completedAt.toISOString() : null,
});

const detail = (o: OrderRecord) => ({
  ...row(o),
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
  notes: o.notes,
});

async function findOwnOrder(req: Request, rawId: unknown) {
  const id = String(rawId ?? "");
  if (!isValidObjectId(id)) throw new HttpError(404, "Order not found");
  const order = await Order.findOne({ _id: id, rider: req.auth!.userId });
  if (!order) throw new HttpError(404, "Order not found");
  return order;
}

async function riderName(req: Request) {
  const u = await User.findById(req.auth!.userId).select("firstName lastName");
  return u ? `${u.firstName} ${u.lastName ?? ""}`.trim() : "Rider";
}

const asRecord = (o: unknown) => o as OrderRecord;

export const listMyOrders: RequestHandler = async (req, res) => {
  const riderId = req.auth!.userId;

  const [activeDocs, recentDocs] = await Promise.all([
    Order.find({ rider: riderId, status: { $in: ACTIVE } }).lean(),
    Order.find({ rider: riderId, status: "completed" }).sort({ completedAt: -1 }).limit(5).lean(),
  ]);

  // Out for delivery first, then oldest assignment first.
  const active = (activeDocs as unknown as OrderRecord[]).sort((a, b) => {
    const rank = (o: OrderRecord) => (o.status === "on_delivery" ? 0 : 1);
    return (
      rank(a) - rank(b) ||
      (a.riderAssignedAt?.getTime() ?? 0) - (b.riderAssignedAt?.getTime() ?? 0)
    );
  });

  res.json({
    active: active.map(row),
    recent: (recentDocs as unknown as OrderRecord[]).map(row),
  });
};

export const getMyOrder: RequestHandler = async (req, res) => {
  const order = await findOwnOrder(req, req.params.id);
  res.json({ order: detail(asRecord(order.toObject())) });
};

export const startDelivery: RequestHandler = async (req, res) => {
  const order = await findOwnOrder(req, req.params.id);

  if (order.status !== "to_ship") {
    throw new HttpError(
      409,
      order.status === "on_delivery"
        ? "This delivery has already started."
        : "This order isn't ready for delivery.",
      "invalid_state",
    );
  }

  applyStatus(order, "on_delivery", { kind: "rider", name: await riderName(req) }, "Package checked; delivery started");
  await order.save();
  res.json({ order: detail(asRecord(order.toObject())) });
};

// PRIC-YYYYMMDD-XXXXXX, using the same alphabet as the code generator (no 0/O/1/I).
const CODE_RE = /PRIC-\d{8}-[A-HJ-NP-Z2-9]{6}/i;

/** Accepts the tracking URL encoded in the QR code, or the bare tracking code. */
function extractCode(raw: string): string | null {
  const text = decodeURIComponent(raw.trim().slice(0, 400).replace(/%(?![0-9a-f]{2})/gi, "%25"));
  const match = text.match(CODE_RE);
  return match ? match[0].toUpperCase() : null;
}

export const scanOrder: RequestHandler = async (req, res) => {
  const { code } = req.body as { code: string };
  const order = await findOwnOrder(req, req.params.id);

  const scanned = extractCode(code);
  if (!scanned) {
    throw new HttpError(
      422,
      "That isn't a PRIC order QR code. Ask the customer to show the QR code from their order.",
      "not_pric_code",
    );
  }
  if (order.status === "completed") {
    throw new HttpError(409, "This order has already been delivered.", "already_completed");
  }
  if (order.status === "cancelled") {
    throw new HttpError(409, "This order was cancelled and can't be delivered.", "cancelled");
  }
  if (order.status !== "on_delivery") {
    throw new HttpError(409, "Start the delivery first, then scan the QR code.", "not_started");
  }
  if (!safeEqual(scanned, order.trackingCode)) {
    logger.warn({ orderId: String(order._id), riderId: req.auth!.userId }, "Rider scanned a QR for a different order");
    throw new HttpError(
      409,
      "This QR code belongs to a different order. Scan the QR code for this delivery.",
      "wrong_order",
    );
  }

  applyStatus(order, "completed", { kind: "rider", name: await riderName(req) }, "Delivered; QR code scanned");
  await order.save();

  res.json({
    ok: true,
    message:
      order.paymentMethod === "cod"
        ? "Delivery confirmed. Cash on delivery marked as paid."
        : "Delivery confirmed.",
    order: detail(asRecord(order.toObject())),
  });
};

type LocationBody = { lat: number; lng: number; accuracy?: number; heading?: number; routeAt?: string };

/** The rider app posts its position every few seconds while a delivery is in progress. */
export const updateLocation: RequestHandler = async (req, res) => {
  const body = req.body as LocationBody;
  const order = await findOwnOrder(req, req.params.id);

  if (order.status !== "on_delivery") {
    throw new HttpError(409, "Start the delivery before sharing your location.", "not_started");
  }

  const plain = order.toObject() as unknown as OrderRecord;
  const pos = { lat: body.lat, lng: body.lng };
  const dest = { lat: plain.address.lat, lng: plain.address.lng };
  const current = (plain.deliveryRoute ?? null) as unknown as StoredRoute | null;

  const route = await refreshRouteIfNeeded(String(order._id), current, pos, dest);

  const set: Record<string, unknown> = {
    riderLocation: { ...pos, accuracy: body.accuracy ?? null, heading: body.heading ?? null, at: new Date() },
  };
  if (route && route !== current) set.deliveryRoute = route;
  await Order.updateOne({ _id: order._id, status: "on_delivery" }, { $set: set });

  res.json({
    ok: true,
    route: publicRoute(route, body.routeAt),
    eta: etaFor(route, pos, dest),
    chat: { unread: await unreadFor(order._id, "rider") },
  });
};

/* ---------------------------------- profile ---------------------------------- */

type ProfileRow = {
  _id: unknown;
  firstName: string;
  lastName?: string | null;
  email: string;
  mobile?: string | null;
  image?: string | null;
  createdAt: Date;
};

const PROFILE_FIELDS = "firstName lastName email mobile image createdAt";

const profileShape = (u: ProfileRow) => ({
  id: String(u._id),
  firstName: u.firstName,
  lastName: u.lastName ?? "",
  name: `${u.firstName} ${u.lastName ?? ""}`.trim(),
  email: u.email,
  phone: u.mobile ?? "",
  image: u.image ?? "",
  joinedAt: u.createdAt.toISOString(),
});

export const getProfile: RequestHandler = async (req, res) => {
  const u = (await User.findById(req.auth!.userId).select(PROFILE_FIELDS).lean()) as unknown as ProfileRow | null;
  if (!u) throw new HttpError(404, "Account not found");
  res.json({ profile: profileShape(u) });
};

export const updateProfile: RequestHandler = async (req, res) => {
  const body = req.body as UpdateRiderProfileBody;
  const set: Record<string, string> = {};
  if (body.mobile !== undefined) set.mobile = body.mobile;
  if (body.image !== undefined) set.image = body.image;

  const u = (await User.findByIdAndUpdate(req.auth!.userId, { $set: set }, { new: true })
    .select(PROFILE_FIELDS)
    .lean()) as unknown as ProfileRow | null;
  if (!u) throw new HttpError(404, "Account not found");
  res.json({ profile: profileShape(u) });
};

/** Signed upload for the rider's own photo (the browser sends the file straight to Cloudinary). */
export const signProfileUpload: RequestHandler = (_req, res) => {
  if (!uploadsConfigured()) {
    throw new HttpError(503, "Photo uploads aren't available right now.", "uploads_disabled");
  }
  res.json(signUpload("pric/riders"));
};

/* --------------------------------- analytics --------------------------------- */

const analyticsQuery = z.object({ range: z.enum(["7", "30", "90", "all"]).default("30") });
const reviewsQuery = z.object({ page: z.coerce.number().int().min(1).max(10_000).default(1) });

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// MongoDB's $dayOfWeek counts 1 = Sunday ... 7 = Saturday.
const MONGO_DAY = [2, 3, 4, 5, 6, 7, 1];

export const getAnalytics: RequestHandler = async (req, res) => {
  const { range } = parseQuery(analyticsQuery, req.query);
  const riderId = new Types.ObjectId(String(req.auth!.userId));
  const since = range === "all" ? null : new Date(Date.now() - Number(range) * 86_400_000);

  const [total, rows, rating, reviews] = await Promise.all([
    Order.countDocuments({ rider: riderId, status: "completed" }),
    Order.aggregate<{ _id: number; n: number }>([
      { $match: { rider: riderId, status: "completed" } },
      { $addFields: { doneAt: { $ifNull: ["$completedAt", "$createdAt"] } } },
      ...(since ? [{ $match: { doneAt: { $gte: since } } }] : []),
      { $group: { _id: { $dayOfWeek: { date: "$doneAt", timezone: MONGO_TZ } }, n: { $sum: 1 } } },
    ]),
    riderRatingSummary(riderId),
    riderReviewsPage(riderId, 1),
  ]);

  const byDay = new Map(rows.map((r) => [r._id, r.n]));
  const byWeekday = WEEKDAYS.map((day, i) => ({ day, orders: byDay.get(MONGO_DAY[i]!) ?? 0 }));

  res.json({
    range,
    delivered: { total, inRange: byWeekday.reduce((s, d) => s + d.orders, 0) },
    byWeekday,
    rating,
    reviews,
  });
};

export const getReviews: RequestHandler = async (req, res) => {
  const { page } = parseQuery(reviewsQuery, req.query);
  res.json(await riderReviewsPage(new Types.ObjectId(String(req.auth!.userId)), page));
};