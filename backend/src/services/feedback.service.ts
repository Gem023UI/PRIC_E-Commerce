import { type FeedbackRecord, ProductFeedback } from "../database/models/feedback.model";
import { Product } from "../database/models/product.model";

const round1 = (n: number) => Math.round(n * 10) / 10;
const PUBLIC_PAGE = 10;
const ADMIN_PAGE = 20;

/** "Juan Dela Cruz" -> "Juan C." */
export function maskName(full: string) {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "Customer";
  const lastWord = parts.length > 1 ? parts[parts.length - 1]! : "";
  return `${first} ${lastWord ? `${lastWord.charAt(0).toUpperCase()}.` : ""}`.trim();
}

export type RatingSummary = { average: number; count: number };

/** Average rating and count of visible reviews, per product. */
export async function ratingSummaries(productId?: number) {
  const rows = await ProductFeedback.aggregate<{ _id: number; avg: number; n: number }>([
    { $match: { hidden: false, ...(productId ? { productId } : {}) } },
    { $group: { _id: "$productId", avg: { $avg: "$rating" }, n: { $sum: 1 } } },
  ]);
  return new Map<number, RatingSummary>(
    rows.map((r) => [r._id, { average: round1(r.avg), count: r.n }]),
  );
}

const publicShape = (f: FeedbackRecord) => ({
  id: String(f._id),
  rating: f.rating,
  comment: f.comment ?? "",
  images: f.images ?? [],
  author: f.authorName,
  createdAt: f.createdAt.toISOString(),
});

export async function productFeedback(productId: number, requestedPage: number) {
  const match = { productId, hidden: false };
  const [total, distRows] = await Promise.all([
    ProductFeedback.countDocuments(match),
    ProductFeedback.aggregate<{ _id: number; n: number }>([
      { $match: match },
      { $group: { _id: "$rating", n: { $sum: 1 } } },
    ]),
  ]);

  const pages = Math.max(1, Math.ceil(total / PUBLIC_PAGE));
  const page = Math.min(requestedPage, pages);
  const rows = (await ProductFeedback.find(match)
    .sort({ createdAt: -1 })
    .skip((page - 1) * PUBLIC_PAGE)
    .limit(PUBLIC_PAGE)
    .lean()) as unknown as FeedbackRecord[];

  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const d of distRows) {
    distribution[d._id] = d.n;
    sum += d._id * d.n;
  }

  return {
    summary: { average: total ? round1(sum / total) : 0, count: total, distribution },
    page,
    pages,
    feedback: rows.map(publicShape),
  };
}

/* ----------------------------------- admin ----------------------------------- */

export const adminFeedbackShape = (f: FeedbackRecord, productName: string) => ({
  id: String(f._id),
  productId: f.productId,
  productName,
  rating: f.rating,
  comment: f.comment ?? "",
  images: f.images ?? [],
  author: f.authorName,
  email: f.email,
  hidden: f.hidden,
  createdAt: f.createdAt.toISOString(),
});

export async function productNameOf(productId: number) {
  const p = (await Product.findOne({ productId }).select("name").lean()) as unknown as { name: string } | null;
  return p?.name ?? `Product #${productId}`;
}

export type AdminFeedbackQuery = {
  status: "all" | "visible" | "hidden";
  productId?: number | undefined;
  page: number;
};

export async function listAdminFeedback(q: AdminFeedbackQuery) {
  const base = q.productId ? { productId: q.productId } : {};
  const filter = {
    ...base,
    ...(q.status === "visible" ? { hidden: false } : q.status === "hidden" ? { hidden: true } : {}),
  };

  const [total, countRows] = await Promise.all([
    ProductFeedback.countDocuments(filter),
    ProductFeedback.aggregate<{ _id: boolean; n: number }>([
      { $match: base },
      { $group: { _id: "$hidden", n: { $sum: 1 } } },
    ]),
  ]);

  const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE));
  const page = Math.min(q.page, pages);
  const rows = (await ProductFeedback.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * ADMIN_PAGE)
    .limit(ADMIN_PAGE)
    .lean()) as unknown as FeedbackRecord[];

  const products = (await Product.find({ productId: { $in: [...new Set(rows.map((r) => r.productId))] } })
    .select("productId name")
    .lean()) as unknown as { productId: number; name: string }[];
  const names = new Map(products.map((p) => [p.productId, p.name]));

  const hidden = countRows.find((r) => r._id === true)?.n ?? 0;
  const visible = countRows.find((r) => r._id === false)?.n ?? 0;

  return {
    total,
    page,
    pages,
    counts: { all: hidden + visible, visible, hidden },
    feedback: rows.map((r) => adminFeedbackShape(r, names.get(r.productId) ?? `Product #${r.productId}`)),
  };
}