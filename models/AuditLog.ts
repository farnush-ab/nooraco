import { Schema, model, models, type Model } from "mongoose";

/** یک کار تغییردهنده در پنل: چه کسی، چه وقت، چه کاری، روی چه چیزی (سند ۳.۰، بخش ۱۱) */
export interface AuditLogDoc {
  at: Date;
  actorPhone: string;
  actorName: string;
  actorRole: string;
  /** کلید کار، مثل products، orders، inventory، products.price */
  action: string;
  summary: string;
  /** شناسه‌ی چیزی که عوض شد (کد محصول، شماره‌ی سفارش، …) */
  target: string;
  meta: Record<string, unknown> | null;
}

const AuditLogSchema = new Schema<AuditLogDoc>({
  at: { type: Date, required: true, default: () => new Date() },
  actorPhone: { type: String, required: true, index: true },
  actorName: { type: String, default: "" },
  actorRole: { type: String, default: "" },
  action: { type: String, required: true, index: true },
  summary: { type: String, required: true },
  target: { type: String, default: "", index: true },
  meta: { type: Schema.Types.Mixed, default: null },
});
AuditLogSchema.index({ at: -1 });

export const AuditLog: Model<AuditLogDoc> = (models.AuditLog as Model<AuditLogDoc>) || model<AuditLogDoc>("AuditLog", AuditLogSchema);
