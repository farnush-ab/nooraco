/* کد تخفیف — منتقل از پرودید (coupon-server) با تفاوت‌های نوراکو: بدون کد تولد، سقف استفاده‌ی کل،
   مشتری ثابت = سفارش «تحویل‌شده». هر شماره هر کد را فقط یک‌بار؛ ایندکس یکتا قاعده را اتمی می‌کند. */
import { AdminError } from "@/lib/admin-error";
import { dbConnect } from "@/lib/mongodb";
import { normalizePhone, toEnDigits } from "@/lib/phone";
import { Coupon, type CouponDoc } from "@/models/Coupon";
import { CouponRedemption } from "@/models/CouponRedemption";
import { Order } from "@/models/Order";
import {
  DEFAULT_LOYALTY_MIN_ORDERS,
  expiresAtEndOfTehranDay,
  isCouponKind,
  normalizeCouponCode,
  type CouponKind,
  type CouponOffer,
  type CouponRecord,
} from "./coupon";

const fa = (n: number) => n.toLocaleString("fa-IR");
const bad = (m: string, status = 400) => new AdminError(m, status);
type Input = Record<string, unknown>;
const asInput = (v: unknown): Input => (v && typeof v === "object" && !Array.isArray(v) ? (v as Input) : {});
const USED = "این کد قبلاً برای این شماره استفاده شده است";
const FULL = "ظرفیت استفاده از این کد تمام شده است";

export function toCouponRecord(doc: CouponDoc): CouponRecord {
  return {
    code: doc.code,
    percent: doc.percent,
    kind: doc.kind,
    expiresAt: doc.expiresAt ? doc.expiresAt.toISOString() : null,
    minOrders: doc.minOrders || 0,
    maxUses: doc.maxUses || 0,
    active: doc.active !== false,
    usageCount: doc.usageCount || 0,
    note: doc.note || "",
    phone: doc.phone || "",
    products: doc.products || [],
    categories: doc.categories || [],
    createdAt: (doc.createdAt || new Date()).toISOString(),
  };
}

function intIn(v: unknown, min: number, max: number, msg: string): number {
  const n = Number(toEnDigits(String(v ?? "")).trim());
  if (!Number.isInteger(n) || n < min || n > max) throw bad(msg);
  return n;
}

export function parseCouponInput(raw: unknown) {
  const body = asInput(raw);
  const code = normalizeCouponCode(body.code);
  if (code.length < 4) throw bad("کد تخفیف باید حداقل ۴ حرف انگلیسی یا عدد باشد");
  const percent = intIn(body.percent, 1, 90, "درصد تخفیف باید عددی از ۱ تا ۹۰ باشد");
  const kindRaw = body.kind ?? "public";
  if (!isCouponKind(kindRaw)) throw bad("نوع کد تخفیف نامعتبر است");
  const kind: CouponKind = kindRaw;
  let expiresAt: Date | null = null;
  const exp = String(body.expiresAt ?? "").trim();
  if (exp) {
    expiresAt = expiresAtEndOfTehranDay(toEnDigits(exp).slice(0, 10));
    if (!expiresAt) throw bad("تاریخ انقضا نامعتبر است");
  }
  const minOrders =
    kind === "loyalty"
      ? body.minOrders === undefined || body.minOrders === ""
        ? DEFAULT_LOYALTY_MIN_ORDERS
        : intIn(body.minOrders, 1, 100, "حداقل سفارش باید عددی از ۱ تا ۱۰۰ باشد")
      : 0;
  const maxUses = body.maxUses === undefined || body.maxUses === "" ? 0 : intIn(body.maxUses, 0, 1_000_000, "سقف استفاده نامعتبر است");
  let phone = "";
  if (kind === "personal") {
    phone = normalizePhone(String(body.phone ?? "")) || "";
    if (!phone) throw bad("برای کد شخصی شماره موبایل مشتری لازم است");
  }
  const note = String(body.note ?? "").trim().slice(0, 200);
  const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean))].slice(0, 100);
  return { code, percent, kind, expiresAt, minOrders, maxUses, phone, active: body.active !== false, note, products: ids(body.products), categories: ids(body.categories) };
}

export async function listAllCoupons(): Promise<CouponRecord[]> {
  await dbConnect();
  const docs = await Coupon.find().sort({ createdAt: -1 }).limit(500);
  return docs.map(toCouponRecord);
}

/** محصول و دسته‌ای که به کد وصل می‌شود باید وجود داشته باشد */
async function checkScope(data: { products: string[]; categories: string[] }) {
  const { Product } = await import("@/models/Product");
  const { Category } = await import("@/models/Category");
  if (data.products.length && (await Product.countDocuments({ id: { $in: data.products } })) !== data.products.length) throw bad("یکی از محصولات انتخاب‌شده پیدا نشد");
  if (data.categories.length && (await Category.countDocuments({ id: { $in: data.categories } })) !== data.categories.length) throw bad("یکی از دسته‌های انتخاب‌شده پیدا نشد");
}

export async function createCoupon(raw: unknown): Promise<CouponRecord> {
  await dbConnect();
  const data = parseCouponInput(raw);
  await checkScope(data);
  try {
    return toCouponRecord(await Coupon.create(data));
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw bad("این کد تخفیف قبلاً ساخته شده است", 409);
    throw err;
  }
}

/** فیلدهای داده‌شده عوض می‌شوند؛ کد ثابت است */
export async function updateCoupon(rawCode: string, raw: unknown): Promise<CouponRecord> {
  await dbConnect();
  const code = normalizeCouponCode(rawCode);
  const doc = await Coupon.findOne({ code });
  if (!doc) throw bad("کد تخفیف پیدا نشد", 404);
  const cur = toCouponRecord(doc);
  const data = parseCouponInput({ ...cur, expiresAt: cur.expiresAt ? cur.expiresAt.slice(0, 10) : "", ...asInput(raw), code });
  /* تاریخ دست‌نخورده نباید با گرد شدن به پایان روز عوض شود */
  if (!("expiresAt" in asInput(raw))) data.expiresAt = doc.expiresAt;
  await checkScope(data);
  const updated = await Coupon.findOneAndUpdate({ code }, { $set: data }, { returnDocument: "after" });
  return toCouponRecord(updated!);
}

export async function deleteCoupon(rawCode: string): Promise<void> {
  await dbConnect();
  const res = await Coupon.deleteOne({ code: normalizeCouponCode(rawCode) });
  if (!res.deletedCount) throw bad("کد تخفیف پیدا نشد", 404);
}

interface Ctx {
  phone?: string | null;
  userId?: string | null;
}

async function couponEligibility(coupon: CouponDoc, ctx: Ctx): Promise<{ eligible: boolean; reason?: string }> {
  if (!coupon.active) return { eligible: false, reason: "این کد فعلاً غیرفعال است" };
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) return { eligible: false, reason: "مهلت این کد تمام شده است" };
  if (coupon.maxUses > 0 && coupon.usageCount >= coupon.maxUses) return { eligible: false, reason: FULL };
  if (coupon.kind === "personal" && (!ctx.phone || ctx.phone !== coupon.phone)) {
    return { eligible: false, reason: "این کد مخصوص مشتری دیگری است" };
  }
  if (ctx.phone && (await CouponRedemption.exists({ code: coupon.code, phone: ctx.phone }))) {
    return { eligible: false, reason: USED };
  }
  if (coupon.kind === "loyalty") {
    if (!ctx.phone) return { eligible: false, reason: "برای کد مشتری ثابت وارد حساب شوید" };
    const need = coupon.minOrders || DEFAULT_LOYALTY_MIN_ORDERS;
    const n = await Order.countDocuments({ "customer.phone": ctx.phone, status: "delivered" });
    if (n < need) return { eligible: false, reason: `این کد برای مشتریانی است که دست‌کم ${fa(need)} سفارش تحویل‌شده دارند` };
  }
  return { eligible: true };
}

const toOffer = (c: CouponDoc, check: { eligible: boolean; reason?: string }): CouponOffer => ({
  code: c.code,
  percent: c.percent,
  kind: c.kind,
  expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
  eligible: check.eligible,
  ...(check.reason ? { reason: check.reason } : {}),
  ...((c.products?.length || 0) + (c.categories?.length || 0) > 0 ? { scoped: true } : {}),
});

/** کدهایی که به مشتری پیشنهاد می‌شود: عمومی برای همه؛ شخصی و ثابت فقط اگر واجد شرایط است */
export async function listOffersFor(ctx: Ctx): Promise<CouponOffer[]> {
  await dbConnect();
  const now = new Date();
  const docs = await Coupon.find({ active: true, $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }] })
    .sort({ createdAt: -1 })
    .limit(50);
  const out: CouponOffer[] = [];
  for (const c of docs) {
    if (c.kind !== "public" && !ctx.phone) continue;
    if (c.kind === "personal" && c.phone !== ctx.phone) continue;
    const check = await couponEligibility(c, ctx);
    if (c.kind !== "public" && !check.eligible) continue;
    out.push(toOffer(c, check));
  }
  return out;
}

export async function previewCoupon(rawCode: unknown, ctx: Ctx): Promise<CouponOffer> {
  await dbConnect();
  const code = normalizeCouponCode(rawCode);
  if (code.length < 4) throw bad("کد تخفیف نامعتبر است");
  const coupon = await Coupon.findOne({ code });
  if (!coupon) throw bad("کد تخفیف پیدا نشد");
  const check = await couponEligibility(coupon, ctx);
  if (!check.eligible) throw bad(check.reason || "این کد قابل استفاده نیست");
  return toOffer(coupon, check);
}

export async function validateCouponForOrder(rawCode: unknown, ctx: { phone: string; userId?: string | null }) {
  const offer = await previewCoupon(rawCode, ctx);
  const doc = await Coupon.findOne({ code: offer.code }).select("products categories").lean();
  return { code: offer.code, percent: offer.percent, products: doc?.products || [], categories: doc?.categories || [] };
}

/** مصرف کد برای یک سفارش — اتمی: سقف کل با شرط روی usageCount، هر شماره با ایندکس یکتا */
export async function recordCouponRedemption(params: { code: string; phone: string; orderNo: string }): Promise<void> {
  await dbConnect();
  const claimed = await Coupon.updateOne(
    { code: params.code, $or: [{ maxUses: { $lte: 0 } }, { $expr: { $lt: ["$usageCount", "$maxUses"] } }] },
    { $inc: { usageCount: 1 } }
  );
  if (!claimed.modifiedCount) throw bad(FULL);
  try {
    await CouponRedemption.create(params);
  } catch (err) {
    await Coupon.updateOne({ code: params.code, usageCount: { $gt: 0 } }, { $inc: { usageCount: -1 } });
    if ((err as { code?: number }).code === 11000) throw bad(USED);
    throw err;
  }
}

/** لغو سفارش: کد به مشتری برمی‌گردد. دوبار صدا زدن بی‌اثر است. */
export async function releaseCouponForOrder(orderNo: string): Promise<void> {
  await dbConnect();
  const row = await CouponRedemption.findOneAndDelete({ orderNo });
  if (row) await Coupon.updateOne({ code: row.code, usageCount: { $gt: 0 } }, { $inc: { usageCount: -1 } });
}
