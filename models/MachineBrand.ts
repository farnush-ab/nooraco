import { Schema, model, models, type Model } from "mongoose";
import type { MachineBrand as MachineBrandShape } from "@/lib/catalog-types";

export type MachineBrandDoc = MachineBrandShape & { createdAt: Date; updatedAt: Date };

const MachineBrandSchema = new Schema<MachineBrandDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    sort: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

export const MachineBrand: Model<MachineBrandDoc> =
  (models.MachineBrand as Model<MachineBrandDoc>) || model<MachineBrandDoc>("MachineBrand", MachineBrandSchema);
