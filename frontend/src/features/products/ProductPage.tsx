"use client";

import Link from "next/link";

import { poppins } from "@/lib/fonts";
import { useProduct } from "@/lib/products";
import { GOLD_GRADIENT } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { ProductDetail } from "./ProductDetails";
import { ProductFeedback } from "./ProductFeedback";

export default function ProductPage({ id }: { id: number }) {
  const { product, loading, notFound } = useProduct(id);

  return (
    <main className={cn(poppins.className, "relative min-h-screen text-white")}>
      <div className="fixed inset-0 bg-cover bg-center" style={{ backgroundImage: "url(/productbg.png)" }}>
        <div className="absolute inset-0 bg-black/70" />
      </div>

      <div className="relative mx-auto max-w-6xl px-5 pb-24 pt-28">
        <Link
          href="/products#product-grid"
          className="inline-flex items-center gap-2 text-sm text-white/75 transition-colors hover:text-[#f4d587]"
        >
          <span aria-hidden="true">←</span> All products
        </Link>

        {loading ? (
          <div className="mt-10 flex flex-col items-center gap-8 md:flex-row md:gap-16" aria-hidden>
            <div className="aspect-square w-[min(78vw,26rem)] animate-pulse rounded-2xl bg-white/5" />
            <div className="w-full max-w-md space-y-4">
              <div className="h-10 w-3/4 animate-pulse rounded bg-white/10" />
              <div className="h-5 w-full animate-pulse rounded bg-white/5" />
              <div className="h-5 w-2/3 animate-pulse rounded bg-white/5" />
            </div>
          </div>
        ) : product ? (
          <>
            <div className="mt-10">
              <ProductDetail product={product} />
            </div>
            <ProductFeedback productId={product.id} />
          </>
        ) : (
          <div className="mt-12 flex flex-col items-center gap-5 rounded-2xl border border-white/15 bg-black/40 px-6 py-16 text-center backdrop-blur-xl">
            <p className="text-lg">
              {notFound ? "We couldn't find that product." : "We couldn't load this product. Please refresh the page."}
            </p>
            <Link
              href="/products#product-grid"
              className="rounded-lg px-7 py-2.5 text-sm font-bold uppercase text-black transition-transform hover:scale-[1.03]"
              style={{ backgroundImage: GOLD_GRADIENT }}
            >
              Browse products
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}