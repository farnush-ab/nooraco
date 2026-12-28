import { Schema, model, models, type Model } from "mongoose";
import type { UserRole } from "@/lib/roles";

export type CustomerType = "retail" | "wholesale";
export type WholesaleRequestStatus = "none" | "pending" | "approved" | "rejected";

export interface WholesaleRequest {
  status: WholesaleRequestStatus;
  shopName: string;
  city: string;
  note: string;
  requestedAt: Date | null;
}

/** آدرس ذخیره‌شده‌ی مشتری؛ حداکثر ۵ */
export interface SavedAddress {
  id: string;
  label: string;
  province: string;
  city: string;
  address: string;
  postalCode: string;
  recipientName: string;
  recipientPhone: string;
}

/** فهرست خرید ذخیره‌شده (خرید تکراری کارگاه‌ها)؛ حداکثر ۲۰ */
export interface SavedList {
  id: string;
  name: string;
  lines: { productId: string; variantId: string; qty: number }[];
  updatedAt: Date;
}

export interface UserDoc {
  phone: string;
  name: string;
  role: UserRole;
  blocked: boolean;
  staffActive: boolean;
  /** کارشناس فنی: تأیید سازگاری و قطعات جایگزین */
  techExpert: boolean;
  /** مشتری عمده (نماینده/کارگاه) درصد تخفیف ثابت دارد */
  customerType: CustomerType;
  /** ۰ تا ۱۰۰ */
  wholesalePercent: number;
  wholesaleRequest: WholesaleRequest;
  /** موجودی کیف پول (تومان). فقط با $inc در سرور کیف پول عوض می‌شود. */
  walletBalance: number;
  addresses: SavedAddress[];
  savedLists: SavedList[];
  /** آخرین سبدِ مرورگر مشتری واردشده؛ برای «سبد رهاشده» در داشبورد. بعد از ثبت سفارش خالی می‌شود. */
  cart: { lines: { productId: string; variantId: string; qty: number }[]; updatedAt: Date | null };
  lastLoginAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const WholesaleRequestSchema = new Schema<WholesaleRequest>(
  {
    status: { type: String, enum: ["none", "pending", "approved", "rejected"], default: "none" },
    shopName: { type: String, default: "" },
    city: { type: String, default: "" },
    note: { type: String, default: "" },
    requestedAt: { type: Date, default: null },
  },
  { _id: false }
);

const SavedAddressSchema = new Schema<SavedAddress>(
  {
    id: { type: String, required: true },
    label: { type: String, default: "" },
    province: { type: String, required: true },
    city: { type: String, required: true },
    address: { type: String, required: true },
    postalCode: { type: String, default: "" },
    recipientName: { type: String, required: true },
    recipientPhone: { type: String, required: true },
  },
  { _id: false }
);

const SavedListSchema = new Schema<SavedList>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    lines: { type: [{ productId: String, variantId: { type: String, default: "" }, qty: Number, _id: false }], default: [] },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const UserSchema = new Schema<UserDoc>(
  {
    phone: { type: String, required: true, unique: true, index: true },
    name: { type: String, default: "" },
    role: {
      type: String,
      /* orders/catalog/support نقش‌های نسخه‌ی قبل‌اند؛ مهاجرت schema:roles-v3 آن‌ها را عوض می‌کند */
      enum: ["customer", "owner", "sales", "accountant", "warehouse", "content", "orders", "catalog", "support"],
      default: "customer",
      index: true,
    },
    blocked: { type: Boolean, default: false, index: true },
    staffActive: { type: Boolean, default: true },
    techExpert: { type: Boolean, default: false },
    customerType: { type: String, enum: ["retail", "wholesale"], default: "retail", index: true },
    wholesalePercent: { type: Number, default: 0, min: 0, max: 100 },
    wholesaleRequest: { type: WholesaleRequestSchema, default: () => ({}) },
    walletBalance: { type: Number, default: 0, min: 0 },
    addresses: { type: [SavedAddressSchema], default: [] },
    savedLists: { type: [SavedListSchema], default: [] },
    cart: {
      lines: { type: [{ productId: String, variantId: { type: String, default: "" }, qty: Number, _id: false }], default: [] },
      updatedAt: { type: Date, default: null },
    },
    lastLoginAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

UserSchema.index({ "wholesaleRequest.status": 1 });
UserSchema.index({ "cart.updatedAt": 1 }, { partialFilterExpression: { "cart.updatedAt": { $type: "date" } } });

export const User: Model<UserDoc> = (models.User as Model<UserDoc>) || model<UserDoc>("User", UserSchema);
