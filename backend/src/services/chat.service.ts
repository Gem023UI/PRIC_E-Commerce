import type { Types } from "mongoose";

import { CHAT_RETENTION_DAYS } from "../config/catalog";
import { ChatMessage, type ChatMessageRecord } from "../database/models/chatMessage.model";
import { Order } from "../database/models/order.model";

const DAY = 86_400_000;
const PAGE_SIZE = 20;
export const EXPIRY_WARNING_DAYS = 3;

export type Side = "customer" | "rider";

export const shapeMessage = (m: ChatMessageRecord) => ({
  id: String(m._id),
  from: m.sender as Side,
  text: m.text,
  at: m.createdAt.toISOString(),
});

/** Messages for one side of the chat. Fetching marks the other side's messages as read. */
export async function listMessages(orderId: Types.ObjectId, viewer: Side, after?: string) {
  const filter: Record<string, unknown> = { orderId };
  const afterDate = after ? new Date(after) : null;
  if (afterDate && !Number.isNaN(afterDate.getTime())) filter.createdAt = { $gt: afterDate };

  const rows = (await ChatMessage.find(filter)
    .sort({ createdAt: 1 })
    .limit(200)
    .lean()) as unknown as ChatMessageRecord[];

  const unreadIds = rows.filter((r) => r.sender !== viewer && !r.readAt).map((r) => r._id);
  if (unreadIds.length > 0) {
    await ChatMessage.updateMany({ _id: { $in: unreadIds } }, { $set: { readAt: new Date() } });
  }
  return rows.map(shapeMessage);
}

export async function addMessage(orderId: Types.ObjectId, sender: Side, text: string) {
  const doc = await ChatMessage.create({
    orderId,
    sender,
    text,
    expiresAt: new Date(Date.now() + CHAT_RETENTION_DAYS * DAY),
  });
  return shapeMessage(doc.toObject() as unknown as ChatMessageRecord);
}

/** How many messages from the other side this viewer hasn't opened yet. */
export const unreadFor = (orderId: Types.ObjectId, viewer: Side) =>
  ChatMessage.countDocuments({ orderId, sender: viewer === "customer" ? "rider" : "customer", readAt: null });

/* ----------------------------------- admin ----------------------------------- */

type OrderBrief = {
  _id: Types.ObjectId;
  trackingCode: string;
  fullName: string;
  status: string;
  rider: { firstName: string; lastName?: string | null } | null;
};

type Group = {
  _id: Types.ObjectId;
  count: number;
  firstAt: Date;
  lastAt: Date;
  expiresAt: Date;
};

function sessionOf(g: Group, order: OrderBrief | undefined, now: number) {
  const msLeft = g.expiresAt.getTime() - now;
  return {
    orderId: String(g._id),
    trackingCode: order?.trackingCode ?? "(order removed)",
    customerName: order?.fullName ?? "",
    riderName: order?.rider ? `${order.rider.firstName} ${order.rider.lastName ?? ""}`.trim() : "",
    orderStatus: order?.status ?? "",
    messages: g.count,
    firstAt: g.firstAt.toISOString(),
    lastAt: g.lastAt.toISOString(),
    expiresAt: g.expiresAt.toISOString(),
    daysLeft: Math.max(0, Math.ceil(msLeft / DAY)),
    expiringSoon: msLeft <= EXPIRY_WARNING_DAYS * DAY,
  };
}

const briefs = async (ids: Types.ObjectId[]) =>
  new Map(
    (
      (await Order.find({ _id: { $in: ids } })
        .select("trackingCode fullName status rider")
        .populate({ path: "rider", select: "firstName lastName" })
        .lean()) as unknown as OrderBrief[]
    ).map((o) => [String(o._id), o]),
  );

const groupStage = [
  {
    $group: {
      _id: "$orderId",
      count: { $sum: 1 },
      firstAt: { $min: "$createdAt" },
      lastAt: { $max: "$createdAt" },
      expiresAt: { $max: "$expiresAt" },
    },
  },
];

export async function listChatSessions(q: { search: string; filter: "all" | "soon"; page: number }) {
  const groups = await ChatMessage.aggregate<Group>([...groupStage, { $sort: { lastAt: -1 } }, { $limit: 2000 }]);
  const orders = await briefs(groups.map((g) => g._id));
  const now = Date.now();

  const all = groups.map((g) => sessionOf(g, orders.get(String(g._id)), now));
  const needle = q.search.toLowerCase();
  const filtered = all.filter(
    (s) =>
      (q.filter === "all" || s.expiringSoon) &&
      (!needle ||
        s.trackingCode.toLowerCase().includes(needle) ||
        s.customerName.toLowerCase().includes(needle) ||
        s.riderName.toLowerCase().includes(needle)),
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(q.page, pages);

  return {
    total: filtered.length,
    page,
    pages,
    counts: { all: all.length, soon: all.filter((s) => s.expiringSoon).length },
    sessions: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
  };
}

export async function getChatSession(orderId: Types.ObjectId) {
  const [group] = await ChatMessage.aggregate<Group>([{ $match: { orderId } }, ...groupStage]);
  if (!group) return null;

  const [orders, rows] = await Promise.all([
    briefs([orderId]),
    ChatMessage.find({ orderId }).sort({ createdAt: 1 }).limit(500).lean() as unknown as Promise<ChatMessageRecord[]>,
  ]);
  return {
    session: sessionOf(group, orders.get(String(orderId)), Date.now()),
    messages: rows.map(shapeMessage),
  };
}

/** Deletes a whole chat session. Returns how many messages were removed. */
export async function eraseChat(orderId: Types.ObjectId) {
  const res = await ChatMessage.deleteMany({ orderId });
  return res.deletedCount ?? 0;
}