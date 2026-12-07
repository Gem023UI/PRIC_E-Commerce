import type { Request, RequestHandler } from "express";
import { type Types, isValidObjectId } from "mongoose";

import { Order } from "../database/models/order.model";
import { addMessage, listMessages } from "../services/chat.service";
import { HttpError } from "../utils/httpError";
import type { ChatMessageBody } from "../validators/chat.validator";

type OrderRef = { _id: Types.ObjectId; status: string };

const idOf = (req: Request) => {
  const id = String(req.params.id ?? "");
  if (!isValidObjectId(id)) throw new HttpError(404, "Order not found");
  return id;
};

async function find(filter: Record<string, unknown>): Promise<OrderRef> {
  const order = (await Order.findOne(filter).select("status").lean()) as unknown as OrderRef | null;
  if (!order) throw new HttpError(404, "Order not found");
  return order;
}

/** The chat only exists while the order is out for delivery. */
function assertOpen(order: OrderRef) {
  if (order.status !== "on_delivery") {
    throw new HttpError(409, "This chat has ended with the delivery.", "chat_closed");
  }
}

const afterOf = (req: Request) => (typeof req.query.after === "string" ? req.query.after : undefined);

/* ---------------------------------- customer ---------------------------------- */

export const customerChatList: RequestHandler = async (req, res) => {
  const order = await find({ _id: idOf(req), email: res.locals.guestEmail as string });
  assertOpen(order);
  res.json({ messages: await listMessages(order._id, "customer", afterOf(req)) });
};

export const customerChatSend: RequestHandler = async (req, res) => {
  const order = await find({ _id: idOf(req), email: res.locals.guestEmail as string });
  assertOpen(order);
  const { text } = req.body as ChatMessageBody;
  res.status(201).json({ message: await addMessage(order._id, "customer", text) });
};

/* ----------------------------------- rider ----------------------------------- */

export const riderChatList: RequestHandler = async (req, res) => {
  const order = await find({ _id: idOf(req), rider: req.auth!.userId });
  assertOpen(order);
  res.json({ messages: await listMessages(order._id, "rider", afterOf(req)) });
};

export const riderChatSend: RequestHandler = async (req, res) => {
  const order = await find({ _id: idOf(req), rider: req.auth!.userId });
  assertOpen(order);
  const { text } = req.body as ChatMessageBody;
  res.status(201).json({ message: await addMessage(order._id, "rider", text) });
};