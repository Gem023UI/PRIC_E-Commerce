"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

import { ChartIcon, ClipboardIcon } from "../admin/icons";

function UserCircleIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.2 18.5a6.5 6.5 0 0 1 11.6 0" />
    </svg>
  );
}

const TABS = [
  { href: "/rider/orders", label: "Orders", icon: ClipboardIcon },
  { href: "/rider/analytics", label: "Analytics", icon: ChartIcon },
  { href: "/rider/profile", label: "Profile", icon: UserCircleIcon },
] as const;

const H = 68; // bar height
const R = 18; // bar corner radius
const BUBBLE = 48; // bubble diameter
const BUBBLE_Y = 2; // bubble centre, measured from the bar's top edge
const NOTCH_HALF = 38; // half-width of the notch at the top edge
const NOTCH_DEPTH = 34;

const notchPath = (cx: number, a: number) =>
  `M ${cx - a} 0 C ${cx - 0.72 * a} 0 ${cx - 0.76 * a} ${NOTCH_DEPTH} ${cx} ${NOTCH_DEPTH} ` +
  `C ${cx + 0.76 * a} ${NOTCH_DEPTH} ${cx + 0.72 * a} 0 ${cx + a} 0`;

function barPath(w: number, cx: number, a: number) {
  return [
    `M ${R} 0`,
    `H ${cx - a}`,
    `C ${cx - 0.72 * a} 0 ${cx - 0.76 * a} ${NOTCH_DEPTH} ${cx} ${NOTCH_DEPTH}`,
    `C ${cx + 0.76 * a} ${NOTCH_DEPTH} ${cx + 0.72 * a} 0 ${cx + a} 0`,
    `H ${w - R}`,
    `A ${R} ${R} 0 0 1 ${w} ${R}`,
    `V ${H - R}`,
    `A ${R} ${R} 0 0 1 ${w - R} ${H}`,
    `H ${R}`,
    `A ${R} ${R} 0 0 1 0 ${H - R}`,
    `V ${R}`,
    `A ${R} ${R} 0 0 1 ${R} 0`,
    "Z",
  ].join(" ");
}

/** Eases a number toward its target (instant when the user prefers reduced motion). */
function useTween(target: number, ms = 280) {
  const [value, setValue] = React.useState(target);
  const current = React.useRef(target);

  React.useEffect(() => {
    const from = current.current;
    if (from === target) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      const v = from + (target - from) * (1 - Math.pow(1 - p, 3));
      current.current = v;
      setValue(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);

  return value;
}

function NavBody({ w, active, gradientId }: { w: number; active: number; gradientId: string }) {
  const cx = useTween(((active + 0.5) * w) / TABS.length);
  // Narrow the notch near the screen edges so it never runs into a corner.
  const a = Math.max(16, Math.min(NOTCH_HALF, cx - R - 1, w - cx - R - 1));
  const ActiveIcon = TABS[active]!.icon;

  return (
    <>
      <svg
        width={w}
        height={H}
        viewBox={`0 0 ${w} ${H}`}
        className="pointer-events-none absolute inset-0 overflow-visible drop-shadow-[0_-6px_18px_rgba(0,0,0,0.5)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8a5a18" />
            <stop offset="50%" stopColor="#f4d587" />
            <stop offset="100%" stopColor="#8a5a18" />
          </linearGradient>
        </defs>
        <path d={barPath(w, cx, a)} fill="#0a0a0a" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
        <path d={notchPath(cx, a)} fill="none" stroke={`url(#${gradientId})`} strokeWidth="2.5" strokeLinecap="round" />
      </svg>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute flex items-center justify-center rounded-full border border-[#efc673]/70 bg-[#0a0a0a] text-[#f4d587] shadow-[0_0_20px_rgba(239,198,115,0.35)]"
        style={{ width: BUBBLE, height: BUBBLE, left: cx - BUBBLE / 2, top: BUBBLE_Y - BUBBLE / 2 }}
      >
        <ActiveIcon className="size-[22px]" />
      </span>

      <ul className="absolute inset-0 grid grid-cols-3">
        {TABS.map((t, i) => {
          const Icon = t.icon;
          const isActive = i === active;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={isActive ? "page" : undefined}
                className="flex h-full flex-col items-center justify-between rounded-2xl px-1 pb-2 pt-3.5 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#efc673]"
              >
                <span className={cn("transition-opacity", isActive ? "opacity-0" : "text-white/55")}>
                  <Icon className="size-[22px]" />
                </span>
                <span
                  className={cn(
                    "text-[11px] leading-none",
                    isActive ? "font-bold text-white" : "font-medium text-white/55",
                  )}
                >
                  {t.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function RiderNav() {
  const pathname = usePathname();
  const gradientId = `nav-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const ref = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(0);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setW(Math.round(el.getBoundingClientRect().width));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const active = pathname.startsWith("/rider/analytics") ? 1 : pathname.startsWith("/rider/profile") ? 2 : 0;

  return (
    <nav
      aria-label="Rider"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
    >
      <div ref={ref} className="pointer-events-auto relative mx-auto max-w-md" style={{ height: H }}>
        {w > 0 && <NavBody w={w} active={active} gradientId={gradientId} />}
      </div>
    </nav>
  );
}