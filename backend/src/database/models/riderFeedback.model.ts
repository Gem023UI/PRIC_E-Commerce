import { type InferSchemaType, Schema, type Types, model } from "mongoose";

const riderFeedbackSchema = new Schema(
  {
    /** One rating per delivered order. */
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
    riderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    /** Shown to the rider: first name and last initial. */
    authorName: { type: String, required: true, trim: true, maxlength: 80 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "", trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

riderFeedbackSchema.index({ riderId: 1, createdAt: -1 });

export type RiderFeedbackRecord = InferSchemaType<typeof riderFeedbackSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const RiderFeedback = model("RiderFeedback", riderFeedbackSchema, "RiderFeedback");