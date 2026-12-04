import { z } from "zod";

import { COUPON_TYPES } from "../database/models/coupon.model";

/* eslint-disable no-control-regex */
const clean = (s: string) =>
  s.replace(/[\u0000-\u001F\u007F<>]/g, "").replace(/\s+/g, " ").trim();
/* eslint-enable no-control-regex */

export const couponSchema = z.object({
  code: z
    .string({ error: "Enter a coupon code." })
    .max(60, "Code is too long.")
    .transform((s) => s.trim().toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9_-]{3,24}$/, "Use 3 to 24 letters, numbers, - or _.")),
  description: z
    .string()
    .max(400)
    .transform(clean)
    .pipe(z.string().max(200, "Keep the description under 200 characters."))
    .optional(),
  type: z.enum(COUPON_TYPES, { error: "Choose a discount type." }),
  value: z
    .number({ error: "Enter the discount value." })
    .gt(0, "Must be more than 0.")
    .max(1_000_000, "Too high."),
  minSpend: z.number({ error: "Enter a minimum spend (0 for none)." }).min(0, "Can't be negative.").max(1_000_000, "Too high.").optional(),
  /** YYYY-MM-DD, valid through the end of that day (Philippine time). Empty or null = no expiry. */
  expiresOn: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Enter a valid date.")
    .refine((s) => s === "" || !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), "Enter a valid date.")
    .nullable()
    .optional(),
  usageLimit: z
    .number()
    .int("Use a whole number.")
    .min(1, "Use at least 1.")
    .max(1_000_000, "Too high.")
    .nullable()
    .optional(),
  active: z.boolean({ error: "Choose whether the coupon is active." }),
});
export type CreateCouponBody = z.output<typeof couponSchema>;

export const updateCouponSchema = couponSchema
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Nothing to update.");
export type UpdateCouponBody = z.output<typeof updateCouponSchema>;