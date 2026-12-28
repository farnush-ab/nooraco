import { Schema, model, models, type Model } from "mongoose";
import { COUPON_KINDS, type CouponKind } from "@/lib/sales/coupon";

export interface CouponDoc {
  code: string;
  percent: number;
  kind: CouponKind;
  expiresAt: Date | null;
  /** loyalty: حداقل سفارش تحویل‌شده */
  minOrders: number;
  active: boolean;
  usageCount: number;
  /** سقف کل استفاده؛ ۰ = بی‌سقف */
  maxUses: number;
  note: string;
  /** کد شخصی: فقط همین شماره */
  phone: string;
  /** محدود به این محصولات/دسته‌ها؛ هر دو خالی = همه‌ی کالاها */
  products: string[];
  categories: string[];
  createdAt: Date;
  updatedAt: Date;
}

const CouponSchema = new Schema<CouponDoc>(
  {
    code: { type: String, required: true, unique: true },
    percent: { type: Number, required: true, min: 1, max: 90 },
    kind: { type: String, enum: COUPON_KINDS, required: true, index: true },
    expiresAt: { type: Date, default: null, index: true },
    minOrders: { type: Number, default: 0 },
    active: { type: Boolean, default: true, index: true },
    usageCount: { type: Number, default: 0 },
    maxUses: { type: Number, default: 0 },
    note: { type: String, default: "" },
    phone: { type: String, default: "", index: true },
    products: { type: [String], default: [] },
    categories: { type: [String], default: [] },
  },
  { timestamps: true }
);

export const Coupon: Model<CouponDoc> = (models.Coupon as Model<CouponDoc>) || model<CouponDoc>("Coupon", CouponSchema);
