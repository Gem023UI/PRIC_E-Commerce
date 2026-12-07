"use client";

import * as React from "react";
import { createPortal } from "react-dom";

import { StarInput } from "@/components/ui/StarRating";
import { poppins } from "@/lib/fonts";
import { api } from "@/lib/orders";
import { GOLD_GRADIENT } from "@/lib/theme";
import { cn } from "@/lib/utils";

type Errors = { rating?: string; comment?: string; form?: string };

export default function RiderFeedbackForm({
  orderId,
  riderName,
  onClose,
  onSaved,
}: {
  orderId: string;
  riderName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const uid = React.useId();
  const [rating, setRating] = React.useState(0);
  const [comment, setComment] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Errors>({});

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (rating < 1) {
      setErrors({ rating: "Choose a star rating." });
      return;
    }

    setBusy(true);
    setErrors({});
    const r = await api(`/api/orders/${orderId}/rider-feedback`, {
      method: "POST",
      body: { rating, comment: comment.trim() },
    });
    setBusy(false);

    if (r.ok || (r.status === 409 && r.data.code === "already_reviewed")) {
      onSaved();
      return;
    }
    const mapped: Errors = {};
    if (r.data.errors?.rating) mapped.rating = r.data.errors.rating;
    if (r.data.errors?.comment) mapped.comment = r.data.errors.comment;
    if (!mapped.rating && !mapped.comment) {
      mapped.form =
        r.status === 401
          ? "Please verify your email again from My Orders, then try once more."
          : (r.data.message ?? "We couldn't save your rating. Please try again.");
    }
    setErrors(mapped);
  }

  return createPortal(
    <div className={cn(poppins.className, "fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto p-4 text-white md:items-center")}>
      <div className="fixed inset-0 bg-black/80" onClick={onClose} aria-hidden />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        onSubmit={submit}
        noValidate
        className="relative my-6 w-full max-w-lg rounded-2xl border border-[#c8933a]/40 bg-[#0a0a0a] p-6 shadow-2xl md:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={`${uid}-title`} className="text-xl font-semibold text-[#f4d587]">
              Rate your rider
            </h2>
            <p className="mt-1 text-sm text-white/65">How was the delivery by {riderName}?</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/15 text-white/80 transition-colors hover:border-white/30 hover:text-white"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="mt-5">
          <p className="mb-1.5 text-sm font-medium">
            Your rating <span aria-hidden="true" className="text-[#efc673]">*</span>
          </p>
          <StarInput
            value={rating}
            onChange={(n) => {
              setRating(n);
              setErrors((p) => ({ ...p, rating: undefined }));
            }}
          />
          {errors.rating && (
            <p role="alert" className="mt-1.5 text-sm text-red-300">
              {errors.rating}
            </p>
          )}
        </div>

        <div className="mt-5">
          <label htmlFor={`${uid}-comment`} className="mb-1.5 block text-sm font-medium">
            Comment <span className="text-white/50">(optional)</span>
          </label>
          <textarea
            id={`${uid}-comment`}
            value={comment}
            onChange={(e) => {
              setComment(e.target.value);
              setErrors((p) => ({ ...p, comment: undefined }));
            }}
            rows={4}
            maxLength={500}
            placeholder="Was the rider friendly, on time and careful with your order?"
            aria-invalid={errors.comment ? true : undefined}
            className={cn(
              "w-full rounded-xl border bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus-visible:border-[#efc673] focus-visible:ring-2 focus-visible:ring-[#efc673]/60",
              errors.comment ? "border-red-400" : "border-white/20",
            )}
          />
          <p className="mt-1 text-right text-xs text-white/45">{comment.length}/500</p>
          {errors.comment && (
            <p role="alert" className="text-sm text-red-300">
              {errors.comment}
            </p>
          )}
        </div>

        <div aria-live="polite" className="mt-3 min-h-5">
          {errors.form && (
            <p role="alert" className="text-sm text-red-300">
              {errors.form}
            </p>
          )}
        </div>

        <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-white/25 px-6 text-sm font-medium transition-colors hover:border-[#efc673]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            aria-busy={busy}
            className="min-h-11 rounded-xl px-6 text-sm font-bold text-black transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-70"
            style={{ backgroundImage: GOLD_GRADIENT }}
          >
            {busy ? "Submitting…" : "Submit rating"}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}