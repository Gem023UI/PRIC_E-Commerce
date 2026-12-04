import { type InferSchemaType, Schema, type Types, model } from "mongoose";

export const COUPON_TYPES = ["percent", "fixed"] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 24 },
    description: { type: String, default: "", trim: true, maxlength: 200 },
    type: { type: String, enum: COUPON_TYPES, required: true },
    /** Percent (1-100) or a PHP amount, depending on type. */
    value: { type: Number, required: true, min: 0 },
    minSpend: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, default: null },
    usageLimit: { type: Number, default: null, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type CouponRecord = InferSchemaType<typeof couponSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const Coupon = model("Coupon", couponSchema, "Coupons");