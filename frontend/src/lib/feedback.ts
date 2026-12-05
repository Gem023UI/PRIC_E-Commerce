import { api } from "@/lib/orders";

export type FeedbackItem = {
  id: string;
  rating: number;
  comment: string;
  images: string[];
  author: string;
  createdAt: string;
};

export type FeedbackList = {
  summary: { average: number; count: number; distribution: Record<number, number> };
  page: number;
  pages: number;
  feedback: FeedbackItem[];
};

export const MAX_FEEDBACK_IMAGES = 3;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export const IMAGE_ACCEPT = TYPES.join(",");

type Sig = { cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string };

export const formatReviewDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });

/** Uploads one review photo straight to Cloudinary. */
export async function uploadFeedbackImage(file: File): Promise<{ url?: string; error?: string }> {
  if (!TYPES.includes(file.type)) return { error: "Choose a JPG, PNG, WebP or GIF photo." };
  if (file.size > MAX_BYTES) return { error: "That photo is over 5 MB. Choose a smaller one." };

  const sig = await api<Sig>("/api/orders/feedback/uploads/sign", { method: "POST" });
  if (!sig.ok || !sig.data.cloudName) {
    return { error: sig.data.message ?? "Photo uploads aren't available right now." };
  }
  const { cloudName, apiKey, timestamp, folder, signature } = sig.data as Sig;

  try {
    const body = new FormData();
    body.append("file", file);
    body.append("api_key", apiKey);
    body.append("timestamp", String(timestamp));
    body.append("folder", folder);
    body.append("signature", signature);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: "POST", body });
    const data = (await res.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
    if (!res.ok || !data.secure_url) return { error: data.error?.message ?? "The upload failed. Please try again." };
    return { url: data.secure_url };
  } catch {
    return { error: "The upload failed. Check your connection and try again." };
  }
}