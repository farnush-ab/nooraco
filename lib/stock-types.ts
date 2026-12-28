/* نوع‌های حرکت انبار — بدون وابستگی سرور، تا رابط پنل هم استفاده کند. */
export const STOCK_MOVE_TYPES = ["in", "out", "adjust", "sale", "return"] as const;
export type StockMoveType = (typeof STOCK_MOVE_TYPES)[number];
export const STOCK_MOVE_LABEL: Record<StockMoveType, string> = {
  in: "ورود کالا",
  out: "خروج دستی",
  adjust: "اصلاح شمارش",
  sale: "ارسال سفارش",
  return: "برگشت سفارش",
};
