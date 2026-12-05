"use client";

import * as React from "react";
import Link from "next/link";

import { MetallicGoldText } from "@/components/brand/MetallicGoldText";
import { Reveal } from "@/components/motion/Reveal";
import { StarRating } from "@/components/ui/StarRating";
import type { ProductItem } from "@/data/products";
import { addToCart } from "@/lib/cart";
import { GOLD_GRADIENT } from "@/lib/theme";

/** Circle + checkmark that draw themselves. */
function AddedCheck() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" strokeDasharray="57" strokeDashoffset="57">
        <animate attributeName="stroke-dashoffset" from="57" to="0" dur="0.4s" fill="freeze" calcMode="spline" keySplines="0.4 0 0.2 1" keyTimes="0;1" />
      </circle>
      <path d="M7.5 12.5l3 3 6-6.5" strokeDasharray="20" strokeDashoffset="20">
        <animate attributeName="stroke-dashoffset" from="20" to="0" dur="0.3s" begin="0.3s" fill="freeze" calcMode="spline" keySplines="0.4 0 0.2 1" keyTimes="0;1" />
      </path>
    </svg>
  );
}

export function ProductDetail({ product }: { product: ProductItem }) {
  const [added, setAdded] = React.useState(false);
  const soldOut = product.stock <= 0;
  const fair = product.fairPrice ?? null;
  const rating = product.rating;

  React.useEffect(() => {
    if (!added) return;
    const t = window.setTimeout(() => setAdded(false), 1500);
    return () => window.clearTimeout(t);
  }, [added]);

  return (
    <section className="flex flex-col items-center gap-8 md:flex-row md:gap-16">
      <Reveal y={32} className="aspect-square w-[min(78vw,26rem)] shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={product.image} alt={product.name} className="h-full w-full object-contain drop-shadow-2xl" />
      </Reveal>

      <div className="max-w-md text-center md:text-left">
        <MetallicGoldText as="h1" fold={false} className="text-2xl font-bold uppercase leading-tight md:text-4xl">
          {product.name}
        </MetallicGoldText>

        {rating && rating.count > 0 && (
          <a
            href="#reviews"
            className="mt-3 inline-flex items-center gap-2 text-sm text-white/80 hover:text-[#f4d587]"
          >
            <StarRating value={rating.average} />
            <span>
              {rating.average.toFixed(1)} · {rating.count} review{rating.count === 1 ? "" : "s"}
            </span>
          </a>
        )}

        <Reveal delay={150}>
          <p className="mt-5 text-base leading-snug md:text-lg">{product.description}</p>
        </Reveal>

        <Reveal delay={250}>
          <div className="mt-6 flex flex-wrap items-baseline justify-center gap-x-4 gap-y-1 md:justify-start">
            <p className="text-xl font-bold md:text-2xl">PHP {product.price.toFixed(2)}</p>
            {fair && (
              <p className="text-sm text-white/70">
                DTI average for similar products:{" "}
                <span className="font-semibold text-white/90">PHP {fair.average.toFixed(2)}</span>
              </p>
            )}
          </div>

          {fair && (
            <div className="mt-3">
              {fair.percentCheaper !== null && (
                <span className="inline-block rounded-full border border-emerald-300/40 bg-emerald-400/15 px-3 py-1 text-sm font-semibold text-emerald-200">
                  {fair.percentCheaper}% more affordable than the DTI average
                </span>
              )}
              <details className="mt-2 text-left text-sm text-white/75">
                <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-[#f4d587]">
                  Based on {fair.count} DTI-regulated product{fair.count === 1 ? "" : "s"}
                </summary>
                <ul className="mt-2 space-y-2">
                  {fair.references.map((r, i) => (
                    <li key={i} className="rounded-lg bg-white/5 px-3 py-2">
                      <p className="font-medium text-white">
                        {r.name}
                        {(r.brand || r.size) && (
                          <span className="font-normal text-white/60"> · {[r.brand, r.size].filter(Boolean).join(" · ")}</span>
                        )}
                      </p>
                      <p className="text-xs text-white/65">
                        SRP PHP {r.srp.toFixed(2)} ·{" "}
                        {r.sourceUrl ? (
                          <a
                            href={r.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline decoration-[#d9a346]/60 underline-offset-2 hover:text-white"
                          >
                            {r.sourceName}
                          </a>
                        ) : (
                          r.sourceName
                        )}
                        {r.asOf && ` · as of ${new Date(r.asOf).toLocaleDateString("en-PH", { month: "short", year: "numeric" })}`}
                      </p>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          )}

          {soldOut ? (
            <p className="mt-2 text-sm font-semibold text-red-300">Sold out</p>
          ) : product.lowStock ? (
            <p className="mt-2 text-sm font-semibold text-amber-300">Only {product.stock} left</p>
          ) : null}
        </Reveal>

        <Reveal delay={350} className="mt-6 flex flex-wrap justify-center gap-3 md:justify-start">
          <button
            type="button"
            disabled={soldOut}
            onClick={() => {
              addToCart({ id: product.id, name: product.name, price: product.price, image: product.image });
              setAdded(true);
            }}
            className="inline-flex min-w-[10.5rem] items-center justify-center gap-2 rounded-lg bg-[#5a3a14] px-7 py-2.5 text-sm font-bold uppercase text-white transition-colors hover:bg-[#6d4718] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[#5a3a14]"
          >
            {added ? (
              <>
                <AddedCheck />
                Added
              </>
            ) : (
              "Add to Cart"
            )}
          </button>
          {soldOut ? (
            <span
              aria-disabled="true"
              className="cursor-not-allowed rounded-lg bg-white/15 px-7 py-2.5 text-sm font-bold uppercase text-white/50"
            >
              Sold out
            </span>
          ) : (
            <Link
              href={`/checkout?buy=${product.id}&qty=1`}
              className="rounded-lg px-7 py-2.5 text-sm font-bold uppercase text-black transition-transform hover:scale-[1.03]"
              style={{ backgroundImage: GOLD_GRADIENT }}
            >
              Buy Now
            </Link>
          )}
        </Reveal>
      </div>
    </section>
  );
}

export default ProductDetail;