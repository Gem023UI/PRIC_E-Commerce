import { type InferSchemaType, Schema, type Types, model } from "mongoose";

const dtiReferenceSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    brand: { type: String, default: "", trim: true, maxlength: 80 },
    size: { type: String, default: "", trim: true, maxlength: 40 },
    /** DTI suggested retail price (PHP) of the comparable item. */
    srp: { type: Number, required: true, min: 0 },
    /** Where the SRP came from, shown to shoppers for credibility. */
    sourceName: { type: String, required: true, trim: true, maxlength: 120 },
    sourceUrl: { type: String, default: "", maxlength: 500 },
    asOf: { type: Date, default: null },
  },
  { _id: false },
);

const productSchema = new Schema(
  {
    /** The public numeric id (kept so existing carts and orders keep working). */
    productId: { type: Number, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: "", trim: true, maxlength: 600 },
    image: { type: String, default: "/products.png", maxlength: 500 },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, required: true, min: 0, default: 10 },
    published: { type: Boolean, default: true },
    dtiReferences: { type: [dtiReferenceSchema], default: [] },
    /** Soft delete: past orders and analytics keep working. */
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

productSchema.index({ deletedAt: 1, published: 1 });

export type ProductRecord = InferSchemaType<typeof productSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const Product = model("Product", productSchema, "Products");