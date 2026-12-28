import { Schema, model, models, type Model, type Types } from "mongoose";
import { PART_REQUEST_SOURCES, PART_REQUEST_STATUSES, type PartRequestSource, type PartRequestStatus, type TimelineKind } from "@/lib/part-request-types";

export { PART_REQUEST_STATUSES, type PartRequestStatus } from "@/lib/part-request-types";

export interface TimelineDoc {
  at: Date;
  by: string;
  kind: TimelineKind;
  text: string;
  status?: PartRequestStatus;
}

/** «درخواست قطعه»: قطعه‌ای که مشتری در سایت پیدا نکرده؛ از فرم سایت، یا ثبت‌شده توسط تیم از واتساپ و تلفن. */
export interface PartRequestDoc {
  /** کد پیگیری، R100001 */
  no: string;
  /** null وقتی تیم برای کسی که حساب ندارد ثبت کرده (واتساپ/تلفن) */
  userId: Types.ObjectId | null;
  name: string;
  phone: string;
  machine: string;
  description: string;
  images: string[];
  source: PartRequestSource;
  status: PartRequestStatus;
  /** کارشناس مسئول */
  assignee: { phone: string; name: string };
  /** پیامی که مشتری در حسابش می‌بیند (و با پیامک می‌رود) */
  answer: string;
  answeredBy: string;
  answeredAt: Date | null;
  /** قطعه‌ی شناسایی‌شده و قیمت اعلام‌شده */
  productId: string;
  quotedPrice: number | null;
  orderNo: string;
  timeline: TimelineDoc[];
  createdAt: Date;
  updatedAt: Date;
}

const TimelineSchema = new Schema<TimelineDoc>(
  {
    at: { type: Date, required: true },
    by: { type: String, default: "" },
    kind: { type: String, required: true },
    text: { type: String, default: "" },
    status: { type: String },
  },
  { _id: false }
);

const PartRequestSchema = new Schema<PartRequestDoc>(
  {
    no: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    name: { type: String, default: "" },
    phone: { type: String, required: true, index: true },
    machine: { type: String, default: "" },
    description: { type: String, required: true },
    images: { type: [String], default: [] },
    source: { type: String, enum: PART_REQUEST_SOURCES, default: "site" },
    status: { type: String, enum: PART_REQUEST_STATUSES, default: "new", index: true },
    assignee: { phone: { type: String, default: "" }, name: { type: String, default: "" } },
    answer: { type: String, default: "" },
    answeredBy: { type: String, default: "" },
    answeredAt: { type: Date, default: null },
    productId: { type: String, default: "" },
    quotedPrice: { type: Number, default: null },
    orderNo: { type: String, default: "" },
    timeline: { type: [TimelineSchema], default: [] },
  },
  { timestamps: true }
);
PartRequestSchema.index({ createdAt: -1 });
PartRequestSchema.index({ "assignee.phone": 1, status: 1 });

export const PartRequest: Model<PartRequestDoc> =
  (models.PartRequest as Model<PartRequestDoc>) || model<PartRequestDoc>("PartRequest", PartRequestSchema);
