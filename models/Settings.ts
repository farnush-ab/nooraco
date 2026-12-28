import { Schema, model, models, type Model } from "mongoose";
import type { StoreSettings } from "@/lib/store-settings";

export interface SettingsDoc extends StoreSettings {
  key: "store";
  updatedAt: Date;
}

/* هر فیلد Mixed باید این‌جا اعلام شود؛ وگرنه strict mode مانگوس آن را بی‌صدا
   دور می‌ریزد و همیشه مقدار پیش‌فرض برمی‌گردد (درسِ پرودید). */
const SettingsSchema = new Schema<SettingsDoc>(
  {
    key: { type: String, required: true, unique: true, default: "store" },
    brand: { type: Schema.Types.Mixed, required: true },
    otp: { type: Schema.Types.Mixed, required: true },
    features: { type: Schema.Types.Mixed, required: true },
    content: { type: Schema.Types.Mixed },
    shipping: { type: Schema.Types.Mixed },
    wallet: { type: Schema.Types.Mixed },
    tax: { type: Schema.Types.Mixed },
    wholesale: { type: Schema.Types.Mixed },
    blockedPhones: { type: [String], default: [] },
  },
  { timestamps: true }
);

export const Settings: Model<SettingsDoc> =
  (models.Settings as Model<SettingsDoc>) || model<SettingsDoc>("Settings", SettingsSchema);
