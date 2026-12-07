import type { RequestHandler } from "express";
import { Types, isValidObjectId } from "mongoose";
import { z } from "zod";

import { eraseChat, getChatSession, listChatSessions } from "../services/chat.service";
import { HttpError } from "../utils/httpError";
import { logger } from "../utils/logger";
import { parseQuery } from "../utils/parseQuery";

const listQuery = z.object({
  search: z.string().trim().max(80).default(""),
  filter: z.enum(["all", "soon"]).default("all"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

const orderIdOf = (raw: unknown) => {
  const id = String(raw ?? "");
  if (!isValidObjectId(id)) throw new HttpError(404, "Chat not found");
  return new Types.ObjectId(id);
};

export const chatSessions: RequestHandler = async (req, res) => {
  res.json(await listChatSessions(parseQuery(listQuery, req.query)));
};

export const chatSession: RequestHandler = async (req, res) => {
  const detail = await getChatSession(orderIdOf(req.params.orderId));
  if (!detail) throw new HttpError(404, "Chat not found");
  res.json(detail);
};

export const chatErase: RequestHandler = async (req, res) => {
  const orderId = orderIdOf(req.params.orderId);
  const deleted = await eraseChat(orderId);
  if (deleted === 0) throw new HttpError(404, "Chat not found");
  logger.info({ orderId: String(orderId), adminId: String(req.auth!.userId), deleted }, "Admin erased a chat session");
  res.json({ ok: true, deleted });
};