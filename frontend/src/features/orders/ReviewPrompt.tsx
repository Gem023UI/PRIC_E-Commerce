"use client";

import { createPortal } from "react-dom";

import { poppins } from "@/lib/fonts";
import type { Order, OrderItem } from "@/lib/orders";
import { GOLD_GRADIENT } from "@/lib/theme";
import { cn } from "@/lib/utils";

const RATE = "shrink-0 rounded-full border border-[#c8933a] px-4 py-1.5 text-xs font-semibold text-[#f4d587] transition-colors hover:bg-[#c8933a]/15";
const DONE = "shrink-0 rounded-full border border-emerald-300/40 px-4 py-1.5 text-xs font-semibold text-emerald-200";

export default function ReviewPrompt({
  order,
  reviewed,
  riderDone,
  onRateProduct,
  onRateRider,
  onClose,
}: {
  order: Order;
  reviewed: number[];
  riderDone: boolean;
  onRateProduct: (item: OrderItem) => void;
  onRateRider: () => void;
  onClose: () => void;
}) {
  const allDone = order.items.every((i) => reviewed.includes(i.productId)) && (!order.riderName || riderDone);

  return createPortal(
    <div className={cn(poppins.className, "fixed inset-0 z-[105] flex items-start justify-center overflow-y-auto p-4 text-white md:items-center")}>
      <div className="fixed inset-0 bg-black/80" onClick={onClose} aria-hidden />
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Rate your delivery"
        className="relative my-6 w-full max-w-lg rounded-2xl border border-[#c8933a]/40 bg-[#0a0a0a] p-6 shadow-2xl md:p-8"
      >
        <h2 className="text-xl font-semibold text-[#f4d587]">Your order was delivered!</h2>
        <p className="mt-1 text-sm text-white/65">Tell us how it went. It only takes a moment, and you can skip any of it.</p>

        <ul className="mt-5 divide-y divide-white/10">
          {order.items.map((i) => (
            <li key={i.productId} className="flex items-center gap-3 py-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={i.image || "/products.png"} alt="" className="size-12 shrink-0 object-contain" />
              <p className="min-w-0 flex-1 text-sm font-medium">{i.name}</p>
              {reviewed.includes(i.productId) ? (
                <span className={DONE}>Reviewed</span>
              ) : (
                <button type="button" onClick={() => onRateProduct(i)} className={RATE}>
                  Rate
                </button>
              )}
            </li>
          ))}
          {order.riderName && (
            <li className="flex items-center gap-3 py-3">
              <span
                aria-hidden="true"
                className="flex size-12 shrink-0 items-center justify-center rounded-full border border-[#c8933a]/60 bg-[#1a1409] text-xs font-bold text-[#f4d587]"
              >
                Rider
              </span>
              <p className="min-w-0 flex-1 text-sm font-medium">
                Your rider, {order.riderName}
              </p>
              {riderDone ? (
                <span className={DONE}>Rated</span>
              ) : (
                <button type="button" onClick={onRateRider} className={RATE}>
                  Rate rider
                </button>
              )}
            </li>
          )}
        </ul>

        <button
          type="button"
          onClick={onClose}
          className={cn(
            "mt-4 min-h-11 w-full rounded-xl text-sm font-bold transition-transform hover:scale-[1.01]",
            allDone ? "text-black" : "border border-white/25 font-medium text-white/85 hover:border-[#efc673]",
          )}
          style={allDone ? { backgroundImage: GOLD_GRADIENT } : undefined}
        >
          {allDone ? "Done" : "Maybe later"}
        </button>
      </section>
    </div>,
    document.body,
  );
}