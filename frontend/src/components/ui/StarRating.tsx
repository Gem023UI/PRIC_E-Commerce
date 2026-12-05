"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

const STAR = "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z";

/** fill is 0 to 1, so averages like 4.3 show a partly filled star. */
function Star({ fill, size }: { fill: number; size: number }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" width={size} height={size} className="absolute inset-0 text-white/25" fill="currentColor" aria-hidden="true">
        <path d={STAR} />
      </svg>
      <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${Math.max(0, Math.min(1, fill)) * 100}%` }}>
        <svg viewBox="0 0 24 24" width={size} height={size} className="max-w-none text-[#f4d587]" fill="currentColor" aria-hidden="true">
          <path d={STAR} />
        </svg>
      </span>
    </span>
  );
}

export function StarRating({ value, size = 16, className }: { value: number; size?: number; className?: string }) {
  return (
    <span role="img" aria-label={`${value.toFixed(1)} out of 5 stars`} className={cn("inline-flex gap-0.5", className)}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} fill={value - i} size={size} />
      ))}
    </span>
  );
}

export function StarInput({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  const [hover, setHover] = React.useState(0);
  const shown = hover || value;

  return (
    <div role="radiogroup" aria-label="Rating" className="inline-flex gap-1" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
          disabled={disabled}
          onClick={() => onChange(n)}
          onMouseEnter={() => setHover(n)}
          className="rounded p-0.5 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#efc673]"
        >
          <Star fill={n <= shown ? 1 : 0} size={32} />
        </button>
      ))}
    </div>
  );
}