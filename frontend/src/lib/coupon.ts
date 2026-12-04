"use client";

import * as React from "react";

import type { CartItem } from "@/lib/cart";
import { api } from "@/lib/orders";

export type CouponQuote = {
  code: string;
  type: "percent" | "fixed";
  value: number;
  description: string;
  minSpend: number;
  discount: number;
};

/* ---- the code the shopper applied (kept across cart and checkout) ---- */

const KEY = "pric-coupon";
const CODE_RE = /^[A-Z0-9_-]{3,24}$/;

let applied: string | null = null;
let loaded = false;
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw && CODE_RE.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

const emit = () => listeners.forEach((l) => l());

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      applied = read();
      emit();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot() {
  if (!loaded) {
    loaded = true;
    applied = read();
  }
  return applied;
}

export function setAppliedCode(code: string | null) {
  applied = code;
  try {
    if (code) window.localStorage.setItem(KEY, code);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: keep in memory */
  }
  emit();
}

export const clearCoupon = () => setAppliedCode(null);

/* ---- server check (the server prices the items itself) ---- */

export async function fetchQuote(
  code: string,
  items: Pick<CartItem, "id" | "quantity">[],
): Promise<{ quote?: CouponQuote; error?: string }> {
  const r = await api<{ coupon: Omit<CouponQuote, "discount">; discount: number }>(
    "/api/orders/coupon/validate",
    { method: "POST", body: { code, items: items.map((i) => ({ productId: i.id, quantity: i.quantity })) } },
  );
  if (r.ok && r.data.coupon && typeof r.data.discount === "number") {
    return { quote: { ...r.data.coupon, discount: r.data.discount } };
  }
  return { error: r.data.errors?.code ?? r.data.message ?? "We couldn't check that coupon. Please try again." };
}

type QuoteState = { status: "idle" | "checking" | "valid" | "invalid"; quote: CouponQuote | null; error: string };

/** Re-checks the applied coupon whenever the items change. `enabled` is false for "Buy now" orders. */
export function useCouponQuote(items: CartItem[], enabled = true) {
  const code = React.useSyncExternalStore(subscribe, getSnapshot, () => null);
  const [state, setState] = React.useState<QuoteState>({ status: "idle", quote: null, error: "" });
  const signature = items.map((i) => `${i.id}:${i.quantity}`).join(",");

  React.useEffect(() => {
    if (!enabled || !code || items.length === 0) {
      setState({ status: "idle", quote: null, error: "" });
      return;
    }
    let alive = true;
    setState((s) => ({ ...s, status: "checking" }));
    void fetchQuote(code, items).then((res) => {
      if (!alive) return;
      setState(
        res.quote
          ? { status: "valid", quote: res.quote, error: "" }
          : { status: "invalid", quote: null, error: res.error ?? "" },
      );
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, signature, enabled]);

  return { code: enabled ? code : null, ...state };
}