import { z } from "zod";

import { env } from "../config/env";

/* eslint-disable no-control-regex */
const multiLine = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
/* eslint-enable no-control-regex */

/** Only photos uploaded to this site's own Cloudinary account are accepted. */
const isOwnImage = (u: string) => {
  const cloud = env.CLOUDINARY_CLOUD_NAME;
  return (
    !!cloud &&
    u.startsWith(`https://res.cloudinary.com/${cloud}/image/upload/`) &&
    /^[^\s"'<>]+$/.test(u)
  );
};

const photo = z
  .string()
  .max(500, "Photo link is too long.")
  .transform((s) => s.trim())
  .pipe(z.string().refine(isOwnImage, "Upload your photos with the photo button."));

export const createFeedbackSchema = z.object({
  productId: z.number({ error: "Choose a product." }).int().positive(),
  rating: z
    .number({ error: "Choose a star rating." })
    .int("Choose a star rating.")
    .min(1, "Choose a star rating.")
    .max(5, "Choose a star rating."),
  comment: z
    .string()
    .max(2000, "Keep your comment under 1,000 characters.")
    .transform(multiLine)
    .pipe(z.string().max(1000, "Keep your comment under 1,000 characters."))
    .optional(),
  images: z.array(photo).max(3, "Add up to 3 photos.").default([]),
});
export type CreateFeedbackInput = z.output<typeof createFeedbackSchema>;

export const feedbackHiddenSchema = z.object({
  hidden: z.boolean({ error: "Choose hidden or visible." }),
});
export type FeedbackHiddenBody = z.output<typeof feedbackHiddenSchema>;

export const riderFeedbackSchema = z.object({
  rating: z
    .number({ error: "Choose a star rating." })
    .int("Choose a star rating.")
    .min(1, "Choose a star rating.")
    .max(5, "Choose a star rating."),
  comment: z
    .string()
    .max(1000, "Keep your comment under 500 characters.")
    .transform(multiLine)
    .pipe(z.string().max(500, "Keep your comment under 500 characters."))
    .optional(),
});
export type RiderFeedbackInput = z.output<typeof riderFeedbackSchema>;