import { Schema, model, models, type Model } from "mongoose";
import { MACHINE_TYPES, type Product as ProductShape, type ProductSpec, type ProductVariant } from "@/lib/catalog-types";

export type ProductDoc = ProductShape & { createdAt: Date; updatedAt: Date };

const VariantSchema = new Schema<ProductVariant>(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    sku: { type: String, default: "" },
    price: { type: Number, default: null },
    available: { type: Boolean, default: true },
  },
  { _id: false }
);

const SpecSchema = new Schema<ProductSpec>(
  {
    key: { type: String, required: true },
    value: { type: String, default: "" },
  },
  { _id: false }
);

const ProductSchema = new Schema<ProductDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    sku: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    desc: { type: String, default: "" },
    category: { type: String, required: true, index: true },
    brand: { type: String, default: "", index: true },
    machineTypes: { type: [String], enum: MACHINE_TYPES, default: [] },
    compatibleMachines: { type: [String], default: [], index: true },
    price: { type: Number, default: null, min: 0 },
    oldPrice: { type: Number, default: null, min: 0 },
    unitLabel: { type: String, default: "عدد" },
    available: { type: Boolean, default: true },
    variants: { type: [VariantSchema], default: [] },
    specs: { type: [SpecSchema], default: [] },
    genuine: { type: Boolean, default: true },
    warranty: { type: String, default: "" },
    featured: { type: Boolean, default: false, index: true },
    badge: { type: String, default: "" },
    images: { type: [String], default: [] },
    sort: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

ProductSchema.index({ name: "text", sku: "text" });

export const Product: Model<ProductDoc> =
  (models.Product as Model<ProductDoc>) || model<ProductDoc>("Product", ProductSchema);
