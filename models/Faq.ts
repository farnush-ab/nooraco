import { Schema, model, models, type Model } from "mongoose";
import type { Faq as FaqShape } from "@/lib/catalog-types";

export type FaqDoc = FaqShape & { createdAt: Date; updatedAt: Date };

const FaqSchema = new Schema<FaqDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    q: { type: String, required: true },
    a: { type: String, default: "" },
    published: { type: Boolean, default: true },
    sort: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

export const Faq: Model<FaqDoc> = (models.Faq as Model<FaqDoc>) || model<FaqDoc>("Faq", FaqSchema);
