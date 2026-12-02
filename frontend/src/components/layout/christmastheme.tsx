"use client";

import { useEffect, useRef } from "react";

/* ------------------------------------------------------------------ */
/* Config: tweak here                                                  */
/* ------------------------------------------------------------------ */

// Files live in /public
const GARLAND_TOP_SRC = "/christmas/garlandtop.svg";
const GARLAND_BOTTOM_SRC = "/christmas/gardlandbottom.svg"; // matches the uploaded filename

// Corner size. The SVGs are square, so this is both width and height.
const CORNER_SIZE = "clamp(100px, 15vw, 200px)";

// Nudge if the artwork has padding inside its viewBox (negative = push offscreen).
const TOP_OFFSET = { left: "0px", top: "0px" };
const BOTTOM_OFFSET = { right: "0px", bottom: "0px" };

// Snow layers: far -> near. `parallax` = max px shift from pointer movement.
const LAYERS = [
  { count: 40, size: [1, 2], speed: [16, 26], alpha: 0.45, parallax: 4, glow: 0 },
  { count: 22, size: [2, 3.5], speed: [28, 42], alpha: 0.7, parallax: 10, glow: 0 },
  { count: 9, size: [4, 7], speed: [48, 68], alpha: 0.85, parallax: 22, glow: 6 },
] as const;

const REFERENCE_AREA = 1440 * 900; // flake counts are tuned for this viewport

/* ------------------------------------------------------------------ */

type Flake = {
  x: number;
  y: number;
  r: number;
  vy: number;
  phase: number;
  sway: number;
  layer: number;
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function Snow() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Respect reduced motion: no animated snow at all.
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let flakes: Flake[] = [];
    let raf = 0;
    let last = performance.now();

    // pointer parallax (normalized -1..1, smoothed)
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };

    const build = () => {
      const scale = Math.min(1.5, Math.max(0.6, (w * h) / REFERENCE_AREA));
      flakes = LAYERS.flatMap((l, layer) =>
        Array.from({ length: Math.round(l.count * scale) }, () => ({
          x: rand(0, w),
          y: rand(0, h),
          r: rand(l.size[0], l.size[1]) / 2,
          vy: rand(l.speed[0], l.speed[1]),
          phase: rand(0, Math.PI * 2),
          sway: rand(6, 18) * (layer + 1) * 0.5,
          layer,
        })),
      );
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
    };

    const onMove = (e: PointerEvent) => {
      target.x = (e.clientX / w) * 2 - 1;
      target.y = (e.clientY / h) * 2 - 1;
    };

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      current.x += (target.x - current.x) * 0.04;
      current.y += (target.y - current.y) * 0.04;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#fff";

      for (const f of flakes) {
        const l = LAYERS[f.layer];
        f.y += f.vy * dt;
        f.phase += dt * 0.6;

        const margin = 20;
        if (f.y - f.r > h + margin) {
          f.y = -margin;
          f.x = rand(0, w);
        }

        const px = f.x + Math.sin(f.phase) * f.sway - current.x * l.parallax;
        const py = f.y - current.y * l.parallax * 0.5;
        // wrap horizontally so parallax shift never exposes an empty edge
        const x = ((px % (w + margin * 2)) + (w + margin * 2)) % (w + margin * 2) - margin;

        ctx.globalAlpha = l.alpha;
        ctx.shadowColor = "rgba(255,255,255,0.9)";
        ctx.shadowBlur = l.glow;
        ctx.beginPath();
        ctx.arc(x, py, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      raf = requestAnimationFrame(frame);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] h-full w-full"
    />
  );
}

export default function ChristmasTheme() {
  return (
    <>
      <Snow />

      {/* top-left garland */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={GARLAND_TOP_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        className="pointer-events-none fixed z-[61] select-none"
        style={{ width: CORNER_SIZE, height: CORNER_SIZE, ...TOP_OFFSET }}
      />

      {/* bottom-right garland */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={GARLAND_BOTTOM_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        className="pointer-events-none fixed z-[61] select-none"
        style={{ width: CORNER_SIZE, height: CORNER_SIZE, ...BOTTOM_OFFSET }}
      />
    </>
  );
}