"use client";

import * as React from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  Delete02Icon,
  MinusSignIcon,
  ShoppingCart01Icon,
} from "@hugeicons/core-free-icons";

import { MetallicGoldText } from "@/components/brand/MetallicGoldText";
import { poppins } from "@/lib/fonts";
import { GOLD_GRADIENT } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { removeFromCart, setQuantity, useCart } from "@/lib/cart";
import { clearCoupon, fetchQuote, setAppliedCode, useCouponQuote } from "@/lib/coupon";

const peso = (n: number) => `PHP ${n.toFixed(2)}`;

const PANEL = "rounded-2xl border border-white/15 bg-black/40 p-6 backdrop-blur-xl";

export function CartPage() {
  const items = useCart();
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);

  const coupon = useCouponQuote(items);
  const discount = coupon.quote && coupon.status !== "invalid" ? coupon.quote.discount : 0;
  const total = Math.max(subtotal - discount, 0);

  const [input, setInput] = React.useState("");
  const [applying, setApplying] = React.useState(false);
  const [applyError, setApplyError] = React.useState("");

  async function apply(e: React.FormEvent) {
    e.preventDefault();
    const code = input.trim().toUpperCase();
    if (!code || applying) return;
    setApplying(true);
    setApplyError("");
    const res = await fetchQuote(code, items);
    setApplying(false);
    if (res.quote) {
      setAppliedCode(res.quote.code);
      setInput("");
    } else {
      setApplyError(res.error ?? "That coupon couldn't be applied.");
    }
  }

  return (
    <main
      className={cn(poppins.className, "relative min-h-screen text-white")}
    >
      <div
        className="fixed inset-0 bg-cover bg-center"
        style={{ backgroundImage: "url(/productbg.png)" }}
      >
        <div className="absolute inset-0 bg-black/70" />
      </div>

      <div className="relative mx-auto max-w-5xl px-5 pb-20 pt-28">
        <MetallicGoldText
          as="h1"
          fold={false}
          className="text-3xl font-bold uppercase md:text-5xl"
        >
          Your Cart
        </MetallicGoldText>

        {items.length === 0 ? (
          <div className="mt-12 flex flex-col items-center gap-5 rounded-2xl border border-white/15 bg-black/40 px-6 py-16 text-center backdrop-blur-xl">
            <HugeiconsIcon
              icon={ShoppingCart01Icon}
              size={48}
              className="text-[#d9a346]"
            />
            <p className="text-lg">Your cart is empty.</p>
            <Link
              href="/products/#product-grid"
              className="rounded-lg px-7 py-2.5 text-sm font-bold uppercase text-black transition-transform hover:scale-[1.03]"
              style={{ backgroundImage: GOLD_GRADIENT }}
            >
              Browse Products
            </Link>
          </div>
        ) : (
          <div className="mt-10 grid items-start gap-8 md:grid-cols-[1fr_20rem]">
            <ul className="flex flex-col gap-4">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-4 rounded-2xl border border-white/15 bg-black/40 p-4 backdrop-blur-xl"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.image}
                    alt={item.name}
                    className="size-20 shrink-0 object-contain md:size-24"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{item.name}</p>
                    <p className="mt-1 text-sm text-white/70">
                      {peso(item.price)}
                    </p>

                    <div className="mt-3 inline-flex items-center rounded-full border border-[#d9a346]/50">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        onClick={() => setQuantity(item.id, item.quantity - 1)}
                        className="flex size-8 items-center justify-center rounded-full text-[#f4d587] hover:bg-white/10"
                      >
                        <HugeiconsIcon icon={MinusSignIcon} size={14} />
                      </button>
                      <span className="w-8 text-center text-sm">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name}`}
                        onClick={() => setQuantity(item.id, item.quantity + 1)}
                        className="flex size-8 items-center justify-center rounded-full text-[#f4d587] hover:bg-white/10"
                      >
                        <HugeiconsIcon icon={Add01Icon} size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-3">
                    <p className="font-bold">
                      {peso(item.price * item.quantity)}
                    </p>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => removeFromCart(item.id)}
                      className="text-white/60 transition-colors hover:text-red-400"
                    >
                      <HugeiconsIcon icon={Delete02Icon} size={18} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-4">
              <aside className={cn(PANEL, "h-fit")}>
                <h2 className="text-lg font-semibold">Order Summary</h2>
                <dl className="mt-5 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-white/70">Subtotal</dt>
                    <dd className={cn(discount > 0 ? "text-white/90" : "text-lg font-bold")}>{peso(subtotal)}</dd>
                  </div>
                  {discount > 0 && (
                    <>
                      <div className="flex items-center justify-between">
                        <dt className="text-white/70">Discount ({coupon.code})</dt>
                        <dd className="font-semibold text-emerald-300">-{peso(discount)}</dd>
                      </div>
                      <div className="flex items-center justify-between border-t border-white/10 pt-2">
                        <dt className="text-white/70">Total</dt>
                        <dd className="text-lg font-bold text-[#f4d587]">{peso(total)}</dd>
                      </div>
                    </>
                  )}
                </dl>
                <p className="mt-2 text-xs text-white/50">Shipping is added at checkout.</p>
                <Link
                  href="/checkout"
                  className="mt-6 block w-full rounded-lg px-7 py-2.5 text-center text-sm font-bold uppercase text-black transition-transform hover:scale-[1.02]"
                  style={{ backgroundImage: GOLD_GRADIENT }}
                >
                  Checkout
                </Link>
                <Link
                  href="/products"
                  className="mt-3 block text-center text-sm text-white/70 hover:text-[#f4d587]"
                >
                  Continue shopping
                </Link>
              </aside>

              <section className={PANEL} aria-label="Coupon">
                <h2 className="text-sm font-semibold">Have a coupon?</h2>
                {coupon.code ? (
                  <div className="mt-3">
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-mono text-sm font-bold tracking-wide text-[#f4d587]">
                          {coupon.code}
                        </p>
                        {coupon.status === "valid" && coupon.quote && (
                          <p className="text-xs text-emerald-300">You save {peso(coupon.quote.discount)}</p>
                        )}
                        {coupon.status === "checking" && <p className="text-xs text-white/55">Checking…</p>}
                      </div>
                      <button
                        type="button"
                        onClick={clearCoupon}
                        className="shrink-0 text-xs font-semibold text-white/70 hover:text-red-300"
                      >
                        Remove
                      </button>
                    </div>
                    {coupon.status === "invalid" && (
                      <p role="alert" className="mt-2 text-sm text-red-300">
                        {coupon.error} This coupon won&apos;t be applied.
                      </p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={apply} className="mt-3" noValidate>
                    <div className="flex gap-2">
                      <input
                        value={input}
                        onChange={(e) => {
                          setInput(e.target.value.toUpperCase());
                          setApplyError("");
                        }}
                        aria-label="Coupon code"
                        aria-invalid={applyError ? true : undefined}
                        placeholder="Enter code"
                        maxLength={24}
                        autoComplete="off"
                        className={cn(
                          "min-h-10 min-w-0 flex-1 rounded-xl border bg-white/5 px-3 text-sm uppercase text-white outline-none placeholder:normal-case placeholder:text-white/40 focus-visible:border-[#efc673] focus-visible:ring-2 focus-visible:ring-[#efc673]/60",
                          applyError ? "border-red-400" : "border-white/20",
                        )}
                      />
                      <button
                        type="submit"
                        disabled={applying || !input.trim()}
                        className="min-h-10 shrink-0 rounded-xl border border-[#c8933a] px-4 text-sm font-semibold text-[#f4d587] transition-colors hover:bg-[#c8933a]/15 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {applying ? "Checking…" : "Apply"}
                      </button>
                    </div>
                    {applyError && (
                      <p role="alert" className="mt-2 text-sm text-red-300">
                        {applyError}
                      </p>
                    )}
                  </form>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export default CartPage;