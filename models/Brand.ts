import { Schema, model, models, type Model } from "mongoose";
import type { Brand as BrandShape } from "@/lib/catalog-types";

export type BrandDoc = BrandShape & { createdAt: Date; updatedAt: Date };

const BrandSchema = new Schema<BrandDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    tagline: { type: String, default: "" },
    en: { type: String, default: "" },
    desc: { type: String, default: "" },
    logo: { type: String, default: "" },
    inHouse: { type: Boolean, default: false },
    sort: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

export const Brand: Model<BrandDoc> = (models.Brand as Model<BrandDoc>) || model<BrandDoc>("Brand", BrandSchema);
