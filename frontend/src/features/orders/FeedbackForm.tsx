"use client";

import * as React from "react";
import { createPortal } from "react-dom";

import { StarInput } from "@/components/ui/StarRating";
import { IMAGE_ACCEPT, MAX_FEEDBACK_IMAGES, uploadFeedbackImage } from "@/lib/feedback";
import { poppins } from "@/lib/fonts";
import { api, type OrderItem } from "@/lib/orders";
import { GOLD_GRADIENT } from "@/lib/theme";
import { cn } from "@/lib/utils";

type Errors = { rating?: string; comment?: string; images?: string; form?: string };

export default function FeedbackForm({
  orderId,
  item,
  onClose,
  onSaved,
}: {
  orderId: string;
  item: OrderItem;
  onClose: () => void;
  onSaved: (productId: number) => void;
}) {
  const uid = React.useId();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [rating, setRating] = React.useState(0);
  const [comment, setComment] = React.useState("");
  const [images, setImages] = React.useState<string[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Errors>({});

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function addFiles(list: FileList | null) {
    const files = Array.from(list ?? []).slice(0, MAX_FEEDBACK_IMAGES - images.length);
    if (files.length === 0) return;
    setErrors((e) => ({ ...e, images: undefined }));
    setUploading(true);
    const urls: string[] = [];
    for (const file of files) {
      const res = await uploadFeedbackImage(file);
      if (res.url) urls.push(res.url);
      else {
        setErrors((e) => ({ ...e, images: res.error }));
        break;
      }
    }
    if (urls.length > 0) setImages((prev) => [...prev, ...urls].slice(0, MAX_FEEDBACK_IMAGES));
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || uploading) return;
    if (rating < 1) {
      setErrors({ rating: "Choose a star rating." });
      return;
    }

    setBusy(true);
    setErrors({});
    const r = await api<{ feedback: { id: string } }>(`/api/orders/${orderId}/feedback`, {
      method: "POST",
      body: { productId: item.productId, rating, comment: comment.trim(), images },
    });
    setBusy(false);

    if (r.ok) {
      onSaved(item.productId);
      return;
    }
    if (r.status === 409 && r.data.code === "already_reviewed") {
      onSaved(item.productId);
      return;
    }
    const mapped: Errors = {};
    if (r.data.errors?.rating) mapped.rating = r.data.errors.rating;
    if (r.data.errors?.comment) mapped.comment = r.data.errors.comment;
    if (r.data.errors?.images) mapped.images = r.data.errors.images;
    if (!mapped.rating && !mapped.comment && !mapped.images) {
      mapped.form =
        r.status === 401
          ? "Please verify your email again from My Orders, then try once more."
          : (r.data.message ?? "We couldn't save your review. Please try again.");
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
          <h2 id={`${uid}-title`} className="text-xl font-semibold text-[#f4d587]">
            Rate this product
          </h2>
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

        <div className="mt-4 flex items-center gap-3 rounded-xl bg-white/5 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.image || "/products.png"} alt="" className="size-12 shrink-0 object-contain" />
          <p className="min-w-0 text-sm font-medium">{item.name}</p>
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
            Your review <span className="text-white/50">(optional)</span>
          </label>
          <textarea
            id={`${uid}-comment`}
            value={comment}
            onChange={(e) => {
              setComment(e.target.value);
              setErrors((p) => ({ ...p, comment: undefined }));
            }}
            rows={4}
            maxLength={1000}
            placeholder="How was the taste, packaging, value for money?"
            aria-invalid={errors.comment ? true : undefined}
            className={cn(
              "w-full rounded-xl border bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus-visible:border-[#efc673] focus-visible:ring-2 focus-visible:ring-[#efc673]/60",
              errors.comment ? "border-red-400" : "border-white/20",
            )}
          />
          <p className="mt-1 text-right text-xs text-white/45">{comment.length}/1000</p>
          {errors.comment && (
            <p role="alert" className="text-sm text-red-300">
              {errors.comment}
            </p>
          )}
        </div>

        <div className="mt-4">
          <p className="mb-1.5 text-sm font-medium">
            Photos <span className="text-white/50">(optional, up to {MAX_FEEDBACK_IMAGES})</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {images.map((src) => (
              <div key={src} className="relative size-20 overflow-hidden rounded-lg border border-white/15">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="Your photo" className="size-full object-cover" />
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() => setImages((prev) => prev.filter((s) => s !== src))}
                  className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-black/80 text-xs leading-none text-white hover:bg-red-500"
                >
                  ×
                </button>
              </div>
            ))}
            {images.length < MAX_FEEDBACK_IMAGES && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept={IMAGE_ACCEPT}
                  multiple
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => void addFiles(e.target.files)}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="flex size-20 items-center justify-center rounded-lg border border-dashed border-[#c8933a] text-xs font-semibold text-[#f4d587] transition-colors hover:bg-[#c8933a]/15 disabled:opacity-60"
                >
                  {uploading ? "Uploading…" : "+ Add photo"}
                </button>
              </>
            )}
          </div>
          {errors.images && (
            <p role="alert" className="mt-1.5 text-sm text-red-300">
              {errors.images}
            </p>
          )}
        </div>

        <div aria-live="polite" className="mt-4 min-h-5">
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
            disabled={busy || uploading}
            aria-busy={busy}
            className="min-h-11 rounded-xl px-6 text-sm font-bold text-black transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-70"
            style={{ backgroundImage: GOLD_GRADIENT }}
          >
            {busy ? "Submitting…" : "Submit review"}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}