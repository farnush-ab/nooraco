/* ثبت سفارش و APIهای مشتری — منتقل از createOrder پرودید با تفاوت‌های نوراکو (سند بخش ۸ و ۹):
   ورود لازم، روش ارسال کشوری، تخفیف عمده یا کد (بزرگ‌تر)، مبلغ فقط از priceCart. */
import { randomBytes } from "node:crypto";
import type { Types } from "mongoose";
import { AdminError } from "@/lib/admin-error";
import { isPhoneBlocked } from "@/lib/blocklist";
import { getStoreSettings } from "@/lib/catalog-server";
import { AQP_MIN_AMOUNT } from "@/lib/aqayepardakht";
import { activeGateway } from "@/lib/gateway";
import { dbConnect } from "@/lib/mongodb";
import { notify } from "@/lib/sms";
import { normalizeFaText } from "@/lib/text";
import { Counter } from "@/models/Counter";
import { Order, type OrderDoc } from "@/models/Order";
import { Product } from "@/models/Product";
import { Category } from "@/models/Category";
import { User, type SavedAddress } from "@/models/User";
import { activeTaxPercent } from "@/lib/store-settings";
import { releaseStock, reserveStock } from "@/lib/stock";
import { parseAddress } from "./address";
import { recordCouponRedemption, releaseCouponForOrder, validateCouponForOrder } from "./coupon-server";
import { ORDER_STATUS_LABEL, isPayMethod, orderDue, type OrderAddress, type PayMethod, type PublicOrder } from "./order-types";
import { priceCart, type CartLine, type PricingProduct } from "./pricing";
import { resolveShipping } from "./shipping";
import { walletShare } from "./wallet";
import { creditWallet, debitWallet, getBalance } from "./wallet-server";

export const MAX_ORDERS_PER_HOUR = 5;
const MAX_NOTES = 500;
const MAX_SAVED_ADDRESSES = 5;

const bad = (m: string, status = 400) => new AdminError(m, status);
const faMoney = (n: number) => `${Math.round(n).toLocaleString("fa-IR")} تومان`;

export interface CreateOrderInput {
  lines: CartLine[];
  address?: OrderAddress | { savedAddressId: string } | null;
  shippingMethod: string;
  pay: PayMethod;
  useWallet?: boolean;
  couponCode?: string;
  notes?: string;
  /** آدرس تازه به آدرس‌های ذخیره‌شده‌ی حساب اضافه شود */
  saveAddress?: boolean;
}

export interface OrderUser {
  id: string;
  phone: string;
}

type OrderDocument = OrderDoc & { _id: Types.ObjectId };

/** پرداخت آنلاینی که به درگاه رفته ولی هنوز تأیید نشده */
export function isPayPending(doc: OrderDoc): boolean {
  if (doc.paymentMethod !== "online" || doc.paymentStatus === "paid" || doc.status === "cancelled") return false;
  const list = doc.payAttempts || [];
  return list.length > 0 && list[list.length - 1].status !== "paid";
}

export function toPublicOrder(doc: OrderDocument, opts?: { token?: boolean }): PublicOrder {
  const walletUsed = doc.walletUsed || 0;
  return {
    orderNo: doc.orderNo,
    status: doc.status,
    statusLabel: ORDER_STATUS_LABEL[doc.status],
    paymentMethod: doc.paymentMethod,
    paymentStatus: doc.paymentStatus,
    items: doc.items.map((it) => ({
      productId: it.productId,
      variantId: it.variantId || "",
      sku: it.sku,
      name: it.name,
      unitLabel: it.unitLabel || "",
      qty: it.qty,
      unitPrice: it.unitPrice,
      lineTotal: it.lineTotal,
      ...(it.retailPrice ? { retailPrice: it.retailPrice } : {}),
      priceKind: it.priceKind || "retail",
    })),
    subtotal: doc.subtotal,
    discount: doc.discount ? { ...doc.discount } : null,
    shippingMethod: {
      id: doc.shippingMethod.id,
      label: doc.shippingMethod.label,
      eta: doc.shippingMethod.eta,
    },
    shippingFee: doc.shippingFee,
    tax: doc.tax || 0,
    taxPercent: doc.taxPercent || 0,
    total: doc.total,
    walletUsed,
    due: orderDue({ total: doc.total, walletUsed }),
    address: doc.address ? { ...doc.address } : null,
    customer: { name: doc.customer.name || "", phone: doc.customer.phone },
    trackingCode: doc.trackingCode || "",
    carrier: doc.carrier || "",
    notes: doc.notes || "",
    createdAt: (doc.createdAt || new Date()).toISOString(),
    /* نام/شماره‌ی کارمند به مشتری (و دارنده‌ی لینک) نشان داده نمی‌شود؛ مقدار واقعی در دیتابیس می‌ماند */
    statusHistory: (doc.statusHistory || []).map((h) => ({
      status: h.status,
      at: new Date(h.at).toISOString(),
      by: h.by === "customer" ? "customer" : "shop",
    })),
    ...(opts?.token ? { viewToken: doc.viewToken } : {}),
    payPending: isPayPending(doc),
    payRef: doc.payRef || "",
    paySandbox: (doc.payAttempts || []).some((a) => a.sandbox && a.status === "paid"),
    cashback: doc.cashback || 0,
    refundedToWallet: doc.refundedToWallet || 0,
  };
}

async function nextOrderNo(): Promise<string> {
  const c = await Counter.findOneAndUpdate({ key: "order" }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" });
  return `N${100000 + c.seq}`;
}

function appUrl(): string {
  return (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
}

export function orderLink(orderNo: string, token: string): string {
  return `${appUrl()}/account/orders/${orderNo}?t=${token}`;
}

async function ownerPhones(): Promise<string[]> {
  const owners = await User.find({
    role: "owner",
    staffActive: true,
    blocked: false,
  })
    .select("phone")
    .lean();
  return owners.map((o) => o.phone);
}

export async function loadProducts(lines: CartLine[]): Promise<Map<string, PricingProduct>> {
  const ids = Array.from(new Set((Array.isArray(lines) ? lines : []).map((l) => String(l?.productId ?? ""))));
  const docs = await Product.find({ id: { $in: ids } }).lean();
  const cats = await Category.find({
    id: { $in: [...new Set(docs.map((d) => d.category))] },
  })
    .select("id parent")
    .lean();
  const parentOf = new Map(cats.map((c) => [c.id, c.parent || ""]));
  return new Map(
    docs.map((p) => [
      p.id,
      {
        id: p.id,
        sku: p.sku,
        name: p.name,
        unitLabel: p.unitLabel || "",
        price: p.price ?? null,
        available: p.available !== false,
        variants: (p.variants || []).map((v) => ({
          id: v.id,
          sku: v.sku || "",
          label: v.label,
          price: v.price ?? null,
          available: v.available !== false,
        })),
        categories: [p.category, parentOf.get(p.category) || ""].filter(Boolean),
        wholesalePrice: p.wholesalePrice ?? null,
        wholesaleMinQty: p.wholesaleMinQty || 0,
        tiers: (p.tiers || []).map((t) => ({
          minQty: t.minQty,
          price: t.price,
        })),
        sellable: p.stock === null || p.stock === undefined ? null : Math.max(0, p.stock - (p.reserved || 0)),
        costPrice: p.costPrice ?? null,
      },
    ])
  );
}

function resolveAddress(raw: CreateOrderInput["address"], saved: SavedAddress[]): OrderAddress {
  if (raw && typeof raw === "object" && "savedAddressId" in raw) {
    const a = saved.find((x) => x.id === raw.savedAddressId);
    if (!a) throw bad("آدرس ذخیره‌شده پیدا نشد");
    return parseAddress(a);
  }
  if (!raw) throw bad("آدرس تحویل را وارد کنید");
  return parseAddress(raw);
}

export async function createOrder(input: CreateOrderInput, user: OrderUser): Promise<PublicOrder> {
  await dbConnect();
  const me = await User.findById(user.id);
  if (!me) throw bad("ابتدا وارد حساب شوید", 401);
  if (me.blocked || (await isPhoneBlocked(me.phone))) throw bad("امکان ثبت سفارش برای این شماره وجود ندارد", 403);

  const settings = await getStoreSettings();
  if (settings.features.maintenance) throw bad("فروشگاه موقتاً در حال به‌روزرسانی است؛ کمی بعد سفارش دهید");
  if (!isPayMethod(input?.pay)) throw bad("روش پرداخت نامعتبر است");

  /* روش ارسال: تحویل حضوری آدرس نمی‌خواهد */
  const methodPreview = settings.shipping.methods.find((m) => m.id === input.shippingMethod && m.enabled);
  const address = methodPreview && !methodPreview.needsAddress ? null : resolveAddress(input.address, me.addresses || []);
  const shipping = resolveShipping(String(input.shippingMethod ?? ""), address?.province || "", settings.shipping);

  if (input.pay === "cod" && !shipping.codAllowed) throw bad(`پرداخت در محل برای «${shipping.label}» ممکن نیست`);
  if (input.pay === "online" && (!settings.features.onlinePay || !activeGateway())) throw bad("پرداخت آنلاین فعلاً فعال نیست");
  const useWallet = input.pay === "wallet" || input.useWallet === true;
  if (useWallet && !settings.wallet.enabled) throw bad("کیف پول فعلاً غیرفعال است");

  const couponCode = typeof input.couponCode === "string" ? input.couponCode.trim() : "";
  const coupon = couponCode
    ? await validateCouponForOrder(couponCode, {
        phone: me.phone,
        userId: user.id,
      })
    : null;
  const notes = normalizeFaText(typeof input.notes === "string" ? input.notes : "").slice(0, MAX_NOTES);

  const priced = priceCart({
    lines: input.lines,
    products: await loadProducts(input.lines),
    wholesalePercent: me.customerType === "wholesale" ? me.wholesalePercent || 0 : 0,
    wholesale: me.customerType === "wholesale",
    taxPercent: activeTaxPercent(settings),
    coupon,
    shippingFee: shipping.fee,
    freeShippingOver: settings.shipping.freeShippingOver,
    minOrder: settings.brand.minOrder,
  });

  const recent = await Order.countDocuments({
    "customer.phone": me.phone,
    createdAt: { $gte: new Date(Date.now() - 3_600_000) },
  });
  if (recent >= MAX_ORDERS_PER_HOUR) throw bad("تعداد سفارش‌های این شماره در یک ساعت گذشته زیاد است؛ کمی بعد تلاش کنید", 429);

  /* سهم کیف پول تا سقف مبلغ؛ اگر همه را بپوشاند سفارش همین حالا با کیف پول پرداخت‌شده است */
  let walletUsed = 0;
  let paymentMethod: PayMethod = input.pay;
  if (useWallet) {
    walletUsed = walletShare(priced.total, await getBalance(user.id));
    /* مانده‌ی آنلاینِ کمتر از حداقل درگاه پرداخت‌شدنی نیست؛ سهم کیف پول کمی کم می‌شود */
    if (input.pay === "online" && walletUsed < priced.total && priced.total - walletUsed < AQP_MIN_AMOUNT) {
      walletUsed = Math.max(0, priced.total - AQP_MIN_AMOUNT);
    }
    if (walletUsed >= priced.total && priced.total > 0) paymentMethod = "wallet";
    else if (input.pay === "wallet") throw bad("موجودی کیف پول برای کل سفارش کافی نیست؛ روش پرداخت دیگری هم انتخاب کنید");
  }

  /* موجودی همین‌جا رزرو می‌شود (اتمی)؛ اگر قدم بعدی شکست خورد آزاد می‌شود */
  const reservedStock = await reserveStock(priced.items.map((it) => ({ productId: it.productId, qty: it.qty })));
  const now = new Date();
  let order: Awaited<ReturnType<typeof Order.create>>[number] | undefined;
  try {
    order = await Order.create({
      orderNo: await nextOrderNo(),
      viewToken: randomBytes(16).toString("hex"),
      userId: me._id,
      customer: {
        name: me.name || address?.recipientName || "",
        phone: me.phone,
      },
      address,
      items: priced.items,
      subtotal: priced.subtotal,
      discount: priced.discount,
      shippingMethod: {
        id: shipping.id,
        label: shipping.label,
        eta: shipping.eta,
      },
      shippingFee: priced.shippingFee,
      tax: priced.tax,
      taxPercent: priced.taxPercent,
      total: priced.total,
      reservedStock,
      notes,
      paymentMethod,
      paymentStatus: paymentMethod === "wallet" ? "paid" : "unpaid",
      status: "pending",
      statusHistory: [{ status: "pending", at: now, by: "customer" }],
      walletUsed,
      channel: me.customerType === "wholesale" ? "wholesale" : "retail",
    });
  } catch (err) {
    await releaseStock(reservedStock);
    throw err;
  }
  /* سبد به سفارش تبدیل شد؛ دیگر «رهاشده» نیست */
  await User.updateOne({ _id: me._id }, { $set: { cart: { lines: [], updatedAt: null } } }).catch(() => undefined);

  if (coupon && priced.couponApplied) {
    try {
      await recordCouponRedemption({
        code: coupon.code,
        phone: me.phone,
        orderNo: order.orderNo,
      });
    } catch (err) {
      await Order.deleteOne({ _id: order._id });
      await releaseStock(reservedStock);
      throw err;
    }
  }

  if (walletUsed > 0) {
    try {
      await debitWallet({
        userId: me._id,
        amount: walletUsed,
        type: "order",
        orderNo: order.orderNo,
        note: `پرداخت سفارش ${order.orderNo}`,
        dedupe: `order:${order.orderNo}`,
        sms: false,
      });
    } catch (err) {
      /* موجودی در همین فاصله خرج شد (سفارش هم‌زمان) → این سفارش ثبت نشود */
      await Order.deleteOne({ _id: order._id });
      await releaseCouponForOrder(order.orderNo);
      await releaseStock(reservedStock);
      throw err;
    }
  }

  if (address && input.saveAddress === true && (me.addresses || []).length < MAX_SAVED_ADDRESSES) {
    const same = (me.addresses || []).some((a) => a.address === address.address && a.postalCode === address.postalCode);
    if (!same) {
      await User.updateOne(
        {
          _id: me._id,
          [`addresses.${MAX_SAVED_ADDRESSES - 1}`]: { $exists: false },
        },
        {
          $push: {
            addresses: {
              id: randomBytes(4).toString("hex"),
              label: "",
              ...address,
            },
          },
        }
      );
    }
  }

  const pub = toPublicOrder(order, { token: true });
  void notify("orderPlaced", me.phone, {
    orderNo: pub.orderNo,
    total: faMoney(pub.total),
    link: orderLink(pub.orderNo, order.viewToken),
  });
  for (const phone of await ownerPhones()) {
    void notify("ownerNewOrder", phone, {
      orderNo: pub.orderNo,
      total: faMoney(pub.total),
      customer: pub.customer.name || pub.customer.phone,
    });
  }
  return pub;
}

export async function listOrdersForUser(userId: string): Promise<PublicOrder[]> {
  await dbConnect();
  const docs = await Order.find({ userId }).sort({ createdAt: -1 }).limit(100);
  return docs.map((d) => toPublicOrder(d));
}

export async function findOrderDoc(orderNo: string) {
  await dbConnect();
  return Order.findOne({ orderNo: String(orderNo || "") });
}

export function canViewOrder(doc: OrderDoc, access: { user?: OrderUser | null; token?: string | null }): boolean {
  if (access.user?.id && String(doc.userId) === access.user.id) return true;
  return !!access.token && access.token === doc.viewToken;
}

/** صاحب سفارش (با نشست) یا دارنده‌ی لینک پیامک؛ بقیه ۴۰۴ می‌گیرند تا وجود سفارش لو نرود */
export async function findOrderForViewer(orderNo: string, access: { user?: OrderUser | null; token?: string | null }): Promise<PublicOrder> {
  const doc = await findOrderDoc(orderNo);
  if (!doc || !canViewOrder(doc, access)) throw bad("سفارش پیدا نشد", 404);
  return toPublicOrder(doc, {
    token: !!access.user && String(doc.userId) === access.user.id,
  });
}

/* ---------- برگشت وجه سفارش لغوشده به کیف پول ---------- */

/**
 * بعد از لغو: سهم کیف پول همیشه برمی‌گردد؛ مبلغی که بیرون از کیف پول پرداخت شده (آنلاین یا در محل)
 * فقط با includePaid. هر بخش کلید یکتای خودش را دارد، پس دوبار صدا زدن پول را دوبار برنمی‌گرداند.
 */
export async function refundCancelledOrderToWallet(doc: OrderDocument, opts: { includePaid: boolean; by?: string }): Promise<number> {
  if (doc.status !== "cancelled") throw bad("فقط سفارش لغوشده قابل برگشت وجه است");
  let total = 0;
  if (doc.walletUsed > 0) {
    const r = await creditWallet({
      userId: doc.userId,
      amount: doc.walletUsed,
      type: "refund",
      orderNo: doc.orderNo,
      note: `برگشت سهم کیف پول سفارش لغوشده ${doc.orderNo}`,
      by: opts.by || "",
      dedupe: `refund-wallet:${doc.orderNo}`,
    });
    if (!r.duplicate) total += doc.walletUsed;
  }
  const paidOutside = doc.paymentStatus === "paid" && doc.paymentMethod !== "wallet" ? orderDue({ total: doc.total, walletUsed: doc.walletUsed }) : 0;
  if (opts.includePaid && paidOutside > 0) {
    const r = await creditWallet({
      userId: doc.userId,
      amount: paidOutside,
      type: "refund",
      orderNo: doc.orderNo,
      note: `برگشت مبلغ پرداخت‌شده‌ی سفارش لغوشده ${doc.orderNo}`,
      by: opts.by || "",
      dedupe: `refund-paid:${doc.orderNo}`,
    });
    if (!r.duplicate) {
      total += paidOutside;
      await Order.updateOne({ _id: doc._id }, { $set: { refundedToWallet: paidOutside } });
    }
  }
  return total;
}

/**
 * لغو توسط مشتری: فقط «در انتظار تأیید»، و نه سفارشی که بیرون از کیف پول پرداخت شده
 * (آن را پشتیبانی لغو می‌کند). شرط در خود کوئری است تا با تأیید هم‌زمان ادمین تداخل نکند.
 */
export async function cancelOrderByCustomer(orderNo: string, user: OrderUser): Promise<PublicOrder> {
  await dbConnect();
  const doc = await Order.findOneAndUpdate(
    {
      orderNo: String(orderNo || ""),
      userId: user.id,
      status: "pending",
      $or: [{ paymentStatus: { $ne: "paid" } }, { paymentMethod: "wallet" }],
    },
    {
      $set: { status: "cancelled" },
      $push: {
        statusHistory: { status: "cancelled", at: new Date(), by: "customer" },
      },
    },
    { returnDocument: "after" }
  );
  if (!doc) {
    const cur = await Order.findOne({
      orderNo: String(orderNo || ""),
      userId: user.id,
    }).lean();
    if (!cur) throw bad("سفارش پیدا نشد", 404);
    if (cur.status === "pending" && cur.paymentStatus === "paid") {
      throw bad("سفارش پرداخت‌شده را فقط پشتیبانی می‌تواند لغو کند؛ با ما تماس بگیرید");
    }
    throw bad("این سفارش دیگر قابل لغو نیست");
  }
  await releaseCouponForOrder(doc.orderNo);
  const { putBackStock } = await import("./lifecycle");
  await putBackStock(doc, "customer");
  await refundCancelledOrderToWallet(doc, { includePaid: true });
  void notify("orderCancelled", doc.customer.phone, {
    orderNo: doc.orderNo,
    refund: doc.walletUsed ? faMoney(doc.walletUsed) : "—",
  });
  return toPublicOrder((await Order.findById(doc._id)) || doc, { token: true });
}
