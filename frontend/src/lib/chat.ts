"use client";

import * as React from "react";

/** Sample address for now. Change it to the real admin contact. */
export const ADMIN_CONTACT_EMAIL = "admin@gmail.com";
export const CHAT_RETENTION_DAYS = 30;
export const MAX_CHAT_LENGTH = 300;
export const RIDER_QUICK_REPLIES = [
  "I'm outside",
  "I'm 5 minutes away",
  "Please call me",
  "I can't find the address",
];

export type ChatMessage = { id: string; from: "customer" | "rider"; text: string; at: string };

/** Works with both `api` (customer) and `adminApi` (rider), which share this shape. */
export type ChatRequest = (
  path: string,
  init?: { method?: "GET" | "POST"; body?: unknown },
) => Promise<{
  ok: boolean;
  status: number;
  data: Record<string, unknown> & { message?: string; code?: string; errors?: Record<string, string> };
}>;

export function mergeMessages(prev: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(prev.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.at.localeCompare(b.at));
}

export const formatChatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });

/** True for a few seconds after the unread count goes up while the chat is closed. */
export function useNewMessageToast(unread: number, panelOpen: boolean) {
  const [show, setShow] = React.useState(false);
  const previous = React.useRef(0);

  React.useEffect(() => {
    const increased = unread > previous.current;
    previous.current = unread;
    if (!increased || panelOpen) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 5000);
    return () => clearTimeout(t);
  }, [unread, panelOpen]);

  return show && !panelOpen;
}