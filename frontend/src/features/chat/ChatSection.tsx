"use client";

import * as React from "react";

import { useNewMessageToast, type ChatRequest } from "@/lib/chat";
import { cn } from "@/lib/utils";

import ChatPanel from "./ChatPanel";

export function ChatSection({
  base,
  request,
  me,
  title,
  otherName,
  unread,
  quickReplies,
}: {
  base: string;
  request: ChatRequest;
  me: "customer" | "rider";
  title: string;
  otherName: string;
  unread: number;
  quickReplies?: string[];
}) {
  const [open, setOpen] = React.useState(false);
  const toast = useNewMessageToast(unread, open);

  return (
    <div className="mt-4">
      {toast && (
        <p role="status" className="mb-2 rounded-xl border border-[#c8933a]/40 bg-[#c8933a]/10 px-4 py-2 text-sm text-[#f4d587]">
          New message from {otherName}
        </p>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-[#c8933a]/60 bg-black/40 px-4 text-left text-sm font-semibold text-[#f4d587] transition-colors hover:bg-[#c8933a]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#efc673]"
      >
        <span>{title}</span>
        <span className="flex items-center gap-2">
          {unread > 0 && !open && (
            <span className="rounded-full bg-[#efc673] px-2 py-0.5 text-xs font-bold text-black">{unread} new</span>
          )}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={cn("size-5 transition-transform", open && "rotate-180")}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>

      {open && (
        <ChatPanel
          base={base}
          request={request}
          me={me}
          otherName={otherName}
          quickReplies={quickReplies}
          onClosed={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export default ChatSection;