import { Schema, model, models, type Model } from "mongoose";

/** نوع هر تغییر موجودی فیزیکی (سند ۳.۰، بخش ۸: تاریخچه‌ی ورود و خروج) */
export const STOCK_MOVE_TYPES = ["in", "out", "adjust", "sale", "return"] as const;
export type StockMoveType = (typeof STOCK_MOVE_TYPES)[number];
export const STOCK_MOVE_LABEL: Record<StockMoveType, string> = {
  in: "ورود کالا",
  out: "خروج دستی",
  adjust: "اصلاح شمارش",
  sale: "ارسال سفارش",
  return: "برگشت سفارش",
};

export interface StockMoveDoc {
  at: Date;
  productId: string;
  sku: string;
  name: string;
  type: StockMoveType;
  /** تغییر موجودی (منفی = خروج) */
  delta: number;
  before: number;
  after: number;
  by: string;
  note: string;
  /** شماره‌ی سفارش، اگر از سفارش آمده */
  ref: string;
}

const StockMoveSchema = new Schema<StockMoveDoc>({
  at: { type: Date, required: true, default: () => new Date() },
  productId: { type: String, required: true, index: true },
  sku: { type: String, default: "" },
  name: { type: String, default: "" },
  type: { type: String, enum: STOCK_MOVE_TYPES, required: true },
  delta: { type: Number, required: true },
  before: { type: Number, required: true },
  after: { type: Number, required: true },
  by: { type: String, default: "" },
  note: { type: String, default: "" },
  ref: { type: String, default: "" },
});
StockMoveSchema.index({ at: -1 });
StockMoveSchema.index({ productId: 1, at: -1 });

export const StockMove: Model<StockMoveDoc> = (models.StockMove as Model<StockMoveDoc>) || model<StockMoveDoc>("StockMove", StockMoveSchema);
