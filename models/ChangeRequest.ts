import { Schema, model, models, type Model } from "mongoose";

/** تغییر حساسی که منتظر تأیید مدیر است (سند ۳.۰، بخش ۱۱): تغییر قیمت، حذف محصول، گروه مشتری.
    برای «customer» شناسه‌ی هدف (productId) شماره‌ی موبایل و productName نام مشتری است. */
export const CHANGE_KINDS = ["price", "delete", "customer"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];
export const CHANGE_STATUSES = ["pending", "approved", "rejected"] as const;
export type ChangeStatus = (typeof CHANGE_STATUSES)[number];

export interface ChangeRequestDoc {
  kind: ChangeKind;
  status: ChangeStatus;
  productId: string;
  productName: string;
  sku: string;
  /** مقدارهای پیشنهادی (فقط فیلدهای قیمتی) */
  changes: Record<string, unknown>;
  /** مقدار همان فیلدها هنگام درخواست */
  before: Record<string, unknown>;
  requestedBy: { phone: string; name: string; role: string };
  requestedAt: Date;
  decidedBy: string;
  decidedAt: Date | null;
  note: string;
}

const ChangeRequestSchema = new Schema<ChangeRequestDoc>({
  kind: { type: String, enum: CHANGE_KINDS, required: true },
  status: { type: String, enum: CHANGE_STATUSES, default: "pending", index: true },
  productId: { type: String, required: true, index: true },
  productName: { type: String, default: "" },
  sku: { type: String, default: "" },
  changes: { type: Schema.Types.Mixed, default: {} },
  before: { type: Schema.Types.Mixed, default: {} },
  requestedBy: { phone: String, name: String, role: String },
  requestedAt: { type: Date, required: true, default: () => new Date() },
  decidedBy: { type: String, default: "" },
  decidedAt: { type: Date, default: null },
  note: { type: String, default: "" },
});
ChangeRequestSchema.index({ status: 1, requestedAt: -1 });

export const ChangeRequest: Model<ChangeRequestDoc> =
  (models.ChangeRequest as Model<ChangeRequestDoc>) || model<ChangeRequestDoc>("ChangeRequest", ChangeRequestSchema);
