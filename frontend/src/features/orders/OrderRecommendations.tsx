"use client";

import * as React from "react";
import Link from "next/link";

import { Reveal } from "@/components/motion/Reveal";
import { api, peso } from "@/lib/orders";

type Rec = {
  id: number;
  name: string;
  image: string;
  price: number;
  stock: number;
  reason: string;
  source: string;
};

export default function OrderRecommendations() {
  const [items, setItems] = React.useState<Rec[] | null>(null);

  React.useEffect(() => {
    let alive = true;
    void api<{ recommendations: Rec[] }>("/api/orders/recommendations").then((r) => {
      if (alive) setItems(r.ok ? (r.data.recommendations ?? []) : []);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!items || items.length === 0) return null;

  return (
    <section aria-labelledby="recs-title" className="mt-8">
      <h2 id="recs-title" className="text-lg font-semibold text-[#f4d587]">
        Recommended for you
      </h2>
      <Reveal delay={60}>
        <ul className="mt-4 grid gap-4 sm:grid-cols-3">
          {items.map((p) => (
            <li key={p.id}>
              <Link
                href={`/products/${p.id}`}
                onClick={() =>
                  void api("/api/orders/recommendations/click", { method: "POST", body: { productId: p.id } })
                }
                className="flex h-full flex-col rounded-2xl border border-white/15 bg-white/5 p-4 backdrop-blur-xl transition-colors hover:border-[#efc673]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#efc673]"
              >
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.image || "/products.png"} alt="" className="size-16 shrink-0 object-contain" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-snug text-white">{p.name}</p>
                    <p className="mt-0.5 text-sm font-bold text-[#f4d587]">{peso(p.price)}</p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-white/60">{p.reason}</p>
              </Link>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}