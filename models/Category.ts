import { Schema, model, models, type Model } from "mongoose";
import type { Category as CategoryShape } from "@/lib/catalog-types";

export type CategoryDoc = CategoryShape & { createdAt: Date; updatedAt: Date };

const CategorySchema = new Schema<CategoryDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    en: { type: String, default: "" },
    parent: { type: String, default: null, index: true },
    icon: { type: String, enum: ["scissor", "needle", "foot", "machine", "blade", "bobbin", "gear"], default: "gear" },
    image: { type: String, default: "" },
    soon: { type: Boolean, default: false },
    sort: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

export const Category: Model<CategoryDoc> =
  (models.Category as Model<CategoryDoc>) || model<CategoryDoc>("Category", CategorySchema);
