"use client";

import Link from "next/link";

import { Reveal } from "@/components/motion/Reveal";
import { peso, type OrderAnalytics } from "@/lib/orders";

const TILE = "rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-xl";
const LABEL = "text-[11px] uppercase tracking-widest text-white/55";

export default function OrderInsights({ analytics: a }: { analytics: OrderAnalytics }) {
  const fav = a.favoriteProduct;

  return (
    <section aria-label="Your order summary" className="mt-8">
      <Reveal delay={60} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={TILE}>
          <p className={LABEL}>Orders placed</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-white">{a.orders}</p>
          <p className="mt-1 text-sm text-white/60">
            {a.itemsBought} {a.itemsBought === 1 ? "item" : "items"} bought
          </p>
        </div>

        <div className={TILE}>
          <p className={LABEL}>Total spent</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#f4d587]">{peso(a.totalSpent)}</p>
          <p className="mt-1 text-sm text-white/60">After coupons, including shipping</p>
        </div>

        <div className={TILE}>
          <p className={LABEL}>Coupons used</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-white">{a.couponsUsed}</p>
          <p className="mt-1 text-sm text-white/60">
            {a.couponsUsed > 0 ? (
              <>
                You saved <span className="font-semibold text-emerald-300">{peso(a.totalSaved)}</span>
              </>
            ) : (
              "No coupons used yet"
            )}
          </p>
        </div>

        <div className={TILE}>
          <p className={LABEL}>Favorite product</p>
          {fav ? (
            <Link
              href={`/products/${fav.id}`}
              className="mt-2 flex items-center gap-3 rounded-xl transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#efc673]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fav.image || "/products.png"} alt="" className="size-14 shrink-0 object-contain" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-snug text-white">{fav.name}</span>
                <span className="block text-xs text-white/60">
                  {fav.units} {fav.units === 1 ? "unit" : "units"} ordered
                </span>
              </span>
            </Link>
          ) : (
            <p className="mt-2 text-sm text-white/60">Order something to see your favorite.</p>
          )}
        </div>
      </Reveal>
    </section>
  );
}