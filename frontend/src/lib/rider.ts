import type { OrderAddress, OrderItem, PaymentMethod, PaymentStatus } from "@/lib/orders";
import { adminApi } from "@/lib/admin-api";

export type RiderStatus = "to_ship" | "on_delivery" | "completed" | "cancelled" | "to_confirm";

export type RiderOrderRow = {
  id: string;
  /** Short reference, e.g. #4F2A91. Riders never see the full tracking code. */
  ref: string;
  status: RiderStatus;
  fullName: string;
  phone: string;
  itemCount: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  /** Cash to collect at the door (0 when nothing is owed). */
  collectAmount: number;
  area: string;
  assignedAt: string | null;
  completedAt: string | null;
};

export type RiderOrderDetail = RiderOrderRow & {
  address: OrderAddress;
  items: OrderItem[];
  notes: string;
};

export const googleMapsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;

export type RiderProfile = {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  phone: string;
  image: string;
  joinedAt: string;
};

export const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("") || "R";

/** "+639171234567" -> "0917 123 4567" */
export function displayPhone(p: string) {
  const d = p.replace(/\D/g, "");
  const local = d.startsWith("63") ? `0${d.slice(2)}` : d;
  return local.length === 11 ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : p;
}

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const PHOTO_ACCEPT = PHOTO_TYPES.join(",");

/** Uploads the rider's photo straight to Cloudinary. */
export async function uploadRiderPhoto(file: File): Promise<{ url?: string; error?: string }> {
  if (!PHOTO_TYPES.includes(file.type)) return { error: "Choose a JPG, PNG, WebP or GIF photo." };
  if (file.size > 5 * 1024 * 1024) return { error: "That photo is over 5 MB. Choose a smaller one." };

  const sig = await adminApi<{
    cloudName: string;
    apiKey: string;
    timestamp: number;
    folder: string;
    signature: string;
  }>("/api/rider/uploads/sign", { method: "POST" });
  if (!sig.ok || !sig.data.cloudName) {
    return { error: sig.data.message ?? "Photo uploads aren't available right now." };
  }
  const { cloudName, apiKey, timestamp, folder, signature } = sig.data as {
    cloudName: string;
    apiKey: string;
    timestamp: number;
    folder: string;
    signature: string;
  };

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