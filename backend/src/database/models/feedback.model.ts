import { type InferSchemaType, Schema, type Types, model } from "mongoose";

const feedbackSchema = new Schema(
  {
    productId: { type: Number, required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    /** Shown publicly: first name and last initial. */
    authorName: { type: String, required: true, trim: true, maxlength: 80 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "", trim: true, maxlength: 1000 },
    images: { type: [String], default: [], validate: (v: string[]) => v.length <= 3 },
    hidden: { type: Boolean, default: false },
    hiddenBy: { type: String, default: "" },
    hiddenAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// One review per product per order.
feedbackSchema.index({ orderId: 1, productId: 1 }, { unique: true });
feedbackSchema.index({ productId: 1, hidden: 1, createdAt: -1 });

export type FeedbackRecord = InferSchemaType<typeof feedbackSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const ProductFeedback = model("ProductFeedback", feedbackSchema, "ProductFeedback");