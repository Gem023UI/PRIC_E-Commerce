import type { Types } from "mongoose";

import { RiderFeedback, type RiderFeedbackRecord } from "../database/models/riderFeedback.model";

const round1 = (n: number) => Math.round(n * 10) / 10;
const PAGE_SIZE = 10;

export type RiderRating = { average: number; count: number; distribution: Record<number, number> };

export async function riderRatingSummary(riderId: Types.ObjectId): Promise<RiderRating> {
  const rows = await RiderFeedback.aggregate<{ _id: number; n: number }>([
    { $match: { riderId } },
    { $group: { _id: "$rating", n: { $sum: 1 } } },
  ]);
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  let sum = 0;
  for (const r of rows) {
    distribution[r._id] = r.n;
    count += r.n;
    sum += r._id * r.n;
  }
  return { average: count ? round1(sum / count) : 0, count, distribution };
}

/** Average rating and review count for several riders at once (admin Riders panel). */
export async function ratingsByRider(ids: Types.ObjectId[]) {
  if (ids.length === 0) return new Map<string, { average: number; count: number }>();
  const rows = await RiderFeedback.aggregate<{ _id: Types.ObjectId; avg: number; n: number }>([
    { $match: { riderId: { $in: ids } } },
    { $group: { _id: "$riderId", avg: { $avg: "$rating" }, n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { average: round1(r.avg), count: r.n }]));
}

/** Reviews that have a comment, newest first. */
export async function riderReviewsPage(riderId: Types.ObjectId, requestedPage: number) {
  const match = { riderId, comment: { $ne: "" } };
  const total = await RiderFeedback.countDocuments(match);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, pages);

  const rows = (await RiderFeedback.find(match)
    .sort({ createdAt: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE)
    .lean()) as unknown as RiderFeedbackRecord[];

  return {
    page,
    pages,
    total,
    feedback: rows.map((r) => ({
      id: String(r._id),
      rating: r.rating,
      comment: r.comment ?? "",
      author: r.authorName,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}