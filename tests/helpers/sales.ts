/* ساخت داده برای تست‌های فروش — روی MongoDB واقعیِ درون‌حافظه‌ای */
import type { OrderAddress } from "../../lib/sales/order-types";

let seq = 0;
export const nextPhone = () => `0913${String(1_000_000 + ++seq).slice(-7)}`;

export const ADDRESS: OrderAddress = {
  province: "اصفهان",
  city: "اصفهان",
  address: "خیابان چهارباغ، کوچه‌ی ۱۲، پلاک ۴",
  postalCode: "۸۱۳۴۸۷۶۵۴۳",
  recipientName: "علی رضایی",
  recipientPhone: "۰۹۱۲۳۴۵۶۷۸۹",
};

/** دو محصول ثابت: تسمه ۱۲۰٬۰۰۰ و سوزن گونه‌دار */
export async function seedSalesProducts() {
  const { Product } = await import("../../models/Product");
  await Product.deleteMany({ id: { $in: ["t-belt", "t-needle"] } });
  await Product.create([
    { id: "t-belt", sku: "TBELT-1", name: "تسمه تست", category: "parts", price: 120_000, unitLabel: "عدد" },
    {
      id: "t-needle",
      sku: "TNDL",
      name: "سوزن تست",
      category: "parts",
      price: 50_000,
      unitLabel: "بسته",
      variants: [{ id: "s90", label: "سایز ۹۰", sku: "TNDL-90", price: 60_000, available: true }],
    },
  ]);
}

export async function makeCustomer(over: Record<string, unknown> = {}) {
  const { User } = await import("../../models/User");
  const u = await User.create({ phone: nextPhone(), name: "مشتری تست", ...over });
  return { id: String(u._id), phone: u.phone };
}

export async function setSettings(set: Record<string, unknown>) {
  const { Settings } = await import("../../models/Settings");
  const { invalidateStoreCache } = await import("../../lib/catalog-server");
  await Settings.updateOne({ key: "store" }, { $set: set });
  invalidateStoreCache();
}
