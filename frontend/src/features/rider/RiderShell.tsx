"use client";

import Link from "next/link";

import { MetallicGoldText } from "@/components/brand/MetallicGoldText";
import { anton, poppins } from "@/lib/fonts";
import { cn } from "@/lib/utils";

import RiderNav from "./RiderNav";
import { RiderAvatar } from "./RiderAvatar";

export function RiderShell({
  user,
  children,
}: {
  user: { name: string; image: string | null };
  children: React.ReactNode;
}) {
  return (
    <div className={cn(poppins.className, "relative z-10 min-h-svh bg-[#050505] text-white")}>
      <header className="sticky top-0 z-20 border-b border-white/10 bg-black/90 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/rider/orders" className="flex items-baseline gap-2" aria-label="My deliveries">
            <MetallicGoldText
              as="span"
              fold={false}
              className={cn(anton.className, "select-none")}
              style={{ fontSize: "1.6rem", lineHeight: 1.1, letterSpacing: "0.05em" }}
            >
              PRIC
            </MetallicGoldText>
            <span className="text-[11px] uppercase tracking-[0.25em] text-white/45">Rider</span>
          </Link>
          <Link href="/rider/profile" aria-label="My profile" className="rounded-full">
            <RiderAvatar name={user.name} image={user.image} size={36} />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pb-[calc(8.5rem+env(safe-area-inset-bottom))] pt-6 md:pt-8">
        {children}
      </main>

      <RiderNav />
    </div>
  );
}

export default RiderShell;