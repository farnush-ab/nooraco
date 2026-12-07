import { Schema, model, models, type Model } from "mongoose";

/** نشانِ داده‌ی یک‌باره‌ای که اعمال شده (مثل درون‌ریزی کاتالوگ)، تا با هر بالا آمدن دوباره اجرا نشود. */
export interface MigrationDoc {
  id: string;
  status: "running" | "done";
  startedAt: Date;
  finishedAt: Date | null;
}

const MigrationSchema = new Schema<MigrationDoc>({
  id: { type: String, required: true, unique: true },
  status: { type: String, enum: ["running", "done"], required: true },
  startedAt: { type: Date, required: true },
  finishedAt: { type: Date, default: null },
});

export const Migration: Model<MigrationDoc> =
  (models.Migration as Model<MigrationDoc>) || model<MigrationDoc>("Migration", MigrationSchema);
