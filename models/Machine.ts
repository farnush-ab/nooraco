import { Schema, model, models, type Model } from "mongoose";
import { MACHINE_TYPES, type Machine as MachineShape } from "@/lib/catalog-types";

export type MachineDoc = MachineShape & { createdAt: Date; updatedAt: Date };

const MachineSchema = new Schema<MachineDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    brand: { type: String, required: true, index: true },
    model: { type: String, required: true },
    type: { type: String, enum: MACHINE_TYPES, required: true, index: true },
    sort: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

export const Machine: Model<MachineDoc> =
  (models.Machine as Model<MachineDoc>) || model<MachineDoc>("Machine", MachineSchema);
