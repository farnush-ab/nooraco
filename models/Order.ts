import { Schema, model, models, type Model, type Types } from "mongoose";
import type {
  OrderAddress,
  OrderDiscount,
  OrderItem,
  OrderShipping,
  OrderStatus,
  PayMethod,
  PayStatus,
} from "@/lib/sales/order-types";
import { ORDER_STATUSES, PAY_METHODS } from "@/lib/sales/order-types";

/** هر بار رفتن به درگاه یک تلاش است؛ transid قبلی گم نمی‌شود تا اگر کاربر
    بعداً همان تراکنش قدیمی را پرداخت کرد، باز هم به همین سفارش برسد. */
export interface PayAttemptDoc {
  transid: string;
  /** مبلغی که سرور هنگام ساخت تراکنش فرستاده (تومان) — تأیید با همین مبلغ */
  amount: number;
  sandbox: boolean;
  status: "pending" | "paid" | "failed";
  trackingNumber: string;
  error: string;
  createdAt: Date;
}

export interface StatusEventDoc {
  status: OrderStatus;
  at: Date;
  by: string;
}

export interface OrderDoc {
  orderNo: string;
  viewToken: string;
  userId: Types.ObjectId;
  customer: { name: string; phone: string };
  address: OrderAddress | null;
  items: OrderItem[];
  subtotal: number;
  discount: OrderDiscount | null;
  shippingMethod: OrderShipping;
  shippingFee: number;
  /** مالیات (تومان) و درصدش هنگام سفارش */
  tax: number;
  taxPercent: number;
  total: number;
  /** موجودی رزروشده برای این سفارش (فقط محصولات کنترل‌شده)؛ با ارسال کسر و با لغو آزاد می‌شود */
  reservedStock: { productId: string; qty: number }[];
  /** موجودی این سفارش از انبار کم شده (ارسال) */
  stockDeducted: boolean;
  notes: string;
  paymentMethod: PayMethod;
  paymentStatus: PayStatus;
  status: OrderStatus;
  statusHistory: StatusEventDoc[];
  trackingCode: string;
  carrier: string;
  /** درگاهی که پرداخت آنلاین این سفارش با آن شروع شده */
  gateway: "" | "zarinpal" | "aqayepardakht";
  /** شناسه‌ی تراکنش آخرین تلاش (transid آقای پرداخت یا authority زرین‌پال) */
  gatewayTransId: string;
  payAttempts: PayAttemptDoc[];
  /** کد رهگیری بانک */
  payRef: string;
  payVerifiedAt: Date | null;
  walletUsed: number;
  /** گروه مشتری هنگام سفارش؛ برای «عمده در برابر خرده‌فروشی» در داشبورد */
  channel: "retail" | "wholesale";
  cashback: number;
  refundedToWallet: number;
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<OrderItem>(
  {
    productId: { type: String, required: true },
    variantId: { type: String, default: "" },
    sku: { type: String, required: true },
    name: { type: String, required: true },
    unitLabel: { type: String, default: "" },
    qty: { type: Number, required: true },
    unitPrice: { type: Number, required: true },
    lineTotal: { type: Number, required: true },
    retailPrice: { type: Number },
    priceKind: { type: String, enum: ["retail", "wholesale", "tier"], default: "retail" },
    unitCost: { type: Number, default: null },
  },
  { _id: false }
);

const PayAttemptSchema = new Schema<PayAttemptDoc>(
  {
    transid: { type: String, required: true },
    amount: { type: Number, required: true },
    sandbox: { type: Boolean, default: false },
    status: { type: String, enum: ["pending", "paid", "failed"], default: "pending" },
    trackingNumber: { type: String, default: "" },
    error: { type: String, default: "" },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

const StatusEventSchema = new Schema<StatusEventDoc>(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, required: true },
    by: { type: String, default: "" },
  },
  { _id: false }
);

const OrderSchema = new Schema<OrderDoc>(
  {
    orderNo: { type: String, required: true, unique: true },
    viewToken: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    customer: {
      name: { type: String, default: "" },
      phone: { type: String, required: true },
    },
    address: { type: Schema.Types.Mixed, default: null },
    items: { type: [OrderItemSchema], required: true },
    subtotal: { type: Number, required: true },
    discount: { type: Schema.Types.Mixed, default: null },
    shippingMethod: { type: Schema.Types.Mixed, required: true },
    shippingFee: { type: Number, required: true },
    tax: { type: Number, default: 0 },
    taxPercent: { type: Number, default: 0 },
    total: { type: Number, required: true },
    reservedStock: { type: [{ productId: String, qty: Number, _id: false }], default: [] },
    stockDeducted: { type: Boolean, default: false },
    notes: { type: String, default: "" },
    paymentMethod: { type: String, enum: PAY_METHODS, required: true },
    paymentStatus: { type: String, enum: ["unpaid", "paid", "failed"], default: "unpaid" },
    status: { type: String, enum: ORDER_STATUSES, default: "pending", index: true },
    statusHistory: { type: [StatusEventSchema], default: [] },
    trackingCode: { type: String, default: "" },
    carrier: { type: String, default: "" },
    gateway: { type: String, default: "" },
    gatewayTransId: { type: String, default: "", index: true },
    payAttempts: { type: [PayAttemptSchema], default: [] },
    payRef: { type: String, default: "" },
    payVerifiedAt: { type: Date, default: null },
    channel: { type: String, enum: ["retail", "wholesale"], default: "retail" },
    walletUsed: { type: Number, default: 0 },
    cashback: { type: Number, default: 0 },
    refundedToWallet: { type: Number, default: 0 },
  },
  { timestamps: true }
);

OrderSchema.index({ createdAt: -1 });
OrderSchema.index({ "payAttempts.transid": 1 });
OrderSchema.index({ "customer.phone": 1, createdAt: -1 });

export const Order: Model<OrderDoc> = (models.Order as Model<OrderDoc>) || model<OrderDoc>("Order", OrderSchema);
