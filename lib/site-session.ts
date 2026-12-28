/* مشتری فعلی در Server Componentها (برای نمایش قیمت عمده و وضعیت ورود). بدون نشست یا با خطا → null. */
import { isValidObjectId } from "mongoose";
import { getAuthSession } from "@/lib/session";
import { dbConnect } from "@/lib/mongodb";
import { User } from "@/models/User";

export interface SiteCustomer {
  id: string;
  phone: string;
  name: string;
  wholesalePercent: number;
  /** حساب عمده‌ی تأییدشده: قیمت عمده‌ی محصول را می‌بیند */
  wholesale: boolean;
}

export async function currentCustomer(): Promise<SiteCustomer | null> {
  try {
    const id = (await getAuthSession())?.user?.id;
    if (!id || !isValidObjectId(id)) return null;
    await dbConnect();
    const u = await User.findById(id).select("phone name customerType wholesalePercent blocked").lean();
    if (!u || u.blocked) return null;
    return { id, phone: u.phone, name: u.name || "", wholesalePercent: u.customerType === "wholesale" ? u.wholesalePercent || 0 : 0, wholesale: u.customerType === "wholesale" };
  } catch {
    return null;
  }
}

/** قیمت با تخفیف عمده (همان گرد کردن priceCart: پایین) */
export const wholesalePrice = (price: number, percent: number) => (percent > 0 ? price - Math.floor((price * percent) / 100) : price);
