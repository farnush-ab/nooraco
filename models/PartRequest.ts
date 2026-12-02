import { Schema, model, models, type Model, type Types } from "mongoose";

export const PART_REQUEST_STATUSES = ["new", "answered", "closed"] as const;
export type PartRequestStatus = (typeof PART_REQUEST_STATUSES)[number];

/** فرم «درخواست قطعه»: مشتری قطعه‌ای را که در سایت پیدا نکرده می‌خواهد. */
export interface PartRequestDoc {
  no: string;
  userId: Types.ObjectId;
  name: string;
  phone: string;
  machine: string;
  description: string;
  images: string[];
  status: PartRequestStatus;
  answer: string;
  answeredBy: string;
  answeredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const PartRequestSchema = new Schema<PartRequestDoc>(
  {
    no: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, default: "" },
    phone: { type: String, required: true, index: true },
    machine: { type: String, default: "" },
    description: { type: String, required: true },
    images: { type: [String], default: [] },
    status: { type: String, enum: PART_REQUEST_STATUSES, default: "new", index: true },
    answer: { type: String, default: "" },
    answeredBy: { type: String, default: "" },
    answeredAt: { type: Date, default: null },
  },
  { timestamps: true }
);
PartRequestSchema.index({ createdAt: -1 });

export const PartRequest: Model<PartRequestDoc> =
  (models.PartRequest as Model<PartRequestDoc>) || model<PartRequestDoc>("PartRequest", PartRequestSchema);
