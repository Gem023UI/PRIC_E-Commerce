import { type InferSchemaType, Schema, type Types, model } from "mongoose";

const chatMessageSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    sender: { type: String, enum: ["customer", "rider"], required: true },
    text: { type: String, required: true, trim: true, maxlength: 300 },
    /** When the other side first fetched it. */
    readAt: { type: Date, default: null },
    /** MongoDB deletes the message automatically once this time passes. */
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

chatMessageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
chatMessageSchema.index({ orderId: 1, createdAt: 1 });

export type ChatMessageRecord = InferSchemaType<typeof chatMessageSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
};

export const ChatMessage = model("ChatMessage", chatMessageSchema, "ChatMessages");