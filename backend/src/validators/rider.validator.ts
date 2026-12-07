import { z } from "zod";

import { env } from "../config/env";
import { mobileField } from "./auth.validator";

/** Only photos uploaded to this site's own Cloudinary account are accepted. */
const isOwnImage = (u: string) => {
  const cloud = env.CLOUDINARY_CLOUD_NAME;
  return (
    !!cloud &&
    u.startsWith(`https://res.cloudinary.com/${cloud}/image/upload/`) &&
    /^[^\s"'<>]+$/.test(u)
  );
};

export const ownImage = z
  .string()
  .max(500, "Photo link is too long.")
  .transform((s) => s.trim())
  .pipe(z.string().refine(isOwnImage, "Upload the photo with the photo button."));

/** What a rider may change about themselves. Name and email are managed by the admin. */
export const updateRiderProfileSchema = z
  .object({
    mobile: mobileField.optional(),
    /** "" removes the photo. */
    image: z.union([z.literal(""), ownImage]).optional(),
  })
  .refine((o) => Object.keys(o).length > 0, "Nothing to update.");
export type UpdateRiderProfileBody = z.output<typeof updateRiderProfileSchema>;