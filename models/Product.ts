import { Schema, model, models, type Model } from "mongoose";
import { MACHINE_TYPES, PRODUCT_DOC_KINDS, type Product as ProductShape, type ProductSpec, type ProductVariant } from "@/lib/catalog-types";

/* در دیتابیس تاریخ‌ها Date اند؛ در شکل عمومی ISO */
export type ProductDoc = Omit<ProductShape, "compatVerifiedAt" | "priceHistory"> & {
  compatVerifiedAt: Date | null;
  priceHistory: { at: Date; by: string; price: number | null; wholesalePrice: number | null; costPrice: number | null; approvedBy: string }[];
  createdAt: Date;
  updatedAt: Date;
};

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

const TierSchema = new Schema({ minQty: { type: Number, required: true }, price: { type: Number, required: true } }, { _id: false });
const LocationSchema = new Schema(
  { shelf: { type: String, default: "" }, level: { type: String, default: "" }, drawer: { type: String, default: "" } },
  { _id: false }
);
const DocSchema = new Schema(
  { kind: { type: String, enum: PRODUCT_DOC_KINDS, default: "other" }, label: { type: String, default: "" }, url: { type: String, required: true } },
  { _id: false }
);
const PriceChangeSchema = new Schema(
  {
    at: { type: Date, required: true },
    by: { type: String, default: "" },
    price: { type: Number, default: null },
    wholesalePrice: { type: Number, default: null },
    costPrice: { type: Number, default: null },
    approvedBy: { type: String, default: "" },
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
    partNumber: { type: String, default: "", index: true },
    country: { type: String, default: "", index: true },
    usage: { type: String, default: "" },
    costPrice: { type: Number, default: null, min: 0 },
    wholesalePrice: { type: Number, default: null, min: 0 },
    wholesaleMinQty: { type: Number, default: 0, min: 0 },
    tiers: { type: [TierSchema], default: [] },
    stock: { type: Number, default: null },
    reserved: { type: Number, default: 0, min: 0 },
    minStock: { type: Number, default: 0, min: 0 },
    incoming: { type: Number, default: 0, min: 0 },
    incomingEta: { type: String, default: "" },
    location: { type: LocationSchema, default: () => ({}) },
    alternatives: { type: [String], default: [] },
    complements: { type: [String], default: [] },
    compatStatus: { type: String, enum: ["draft", "verified"], default: "draft", index: true },
    compatVerifiedBy: { type: String, default: "" },
    compatVerifiedAt: { type: Date, default: null },
    videoUrl: { type: String, default: "" },
    docs: { type: [DocSchema], default: [] },
    seoTitle: { type: String, default: "" },
    seoDescription: { type: String, default: "" },
    priceHistory: { type: [PriceChangeSchema], default: [] },
  },
  { timestamps: true }
);

ProductSchema.index({ name: "text", sku: "text" });
ProductSchema.index({ stock: 1, minStock: 1 });

export const Product: Model<ProductDoc> =
  (models.Product as Model<ProductDoc>) || model<ProductDoc>("Product", ProductSchema);
