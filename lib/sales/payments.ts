/* ---------------------------------------------------------
   پرداخت آنلاین سفارش — منتقل از order-server پرودید (settleAqpAttempt و هم‌خانواده).

   قاعده‌ها (عیناً پرودید):
   - «پرداخت شد» را فقط verify سمت سرور ثابت می‌کند، با مبلغی که خود سرور هنگام ساخت
     تراکنش در payAttempts ذخیره کرده. پارامترهای بازگشت فقط برای پیدا کردن تراکنش‌اند.
   - هر تغییر وضعیت شرطی/اتمی است؛ «پرداخت‌شده» هیچ‌وقت برنمی‌گردد.
   - خطای ارتباطی هنگام verify سفارش را «ناموفق» نمی‌کند (شاید پول رسیده باشد).
   - پرداخت دوم برای سفارشی که پرداخت شده، یک‌بار به کیف پول برمی‌گردد.
   --------------------------------------------------------- */
import type { Types } from "mongoose";
import { AdminError } from "@/lib/admin-error";
import {
  AqayepardakhtError,
  aqayepardakhtCreate,
  aqayepardakhtVerify,
} from "@/lib/aqayepardakht";
import { activeGateway } from "@/lib/gateway";
import { globalSingleton } from "@/lib/global-store";
import { paymentLog } from "@/lib/payment-log";
import { notify } from "@/lib/sms";
import { ZarinpalError, getZarinpalConfig, isZarinpalSandbox, zarinpalRequestPayment, zarinpalStartPayUrl, zarinpalVerifyPayment } from "@/lib/zarinpal";
import { Order, type OrderDoc, type PayAttemptDoc } from "@/models/Order";
import { orderDue, type PublicOrder } from "./order-types";
import { canViewOrder, findOrderDoc, orderLink, refundCancelledOrderToWallet, toPublicOrder, type OrderUser } from "./orders";
import { creditWallet } from "./wallet-server";

type OrderDocument = OrderDoc & { _id: Types.ObjectId; save: () => Promise<unknown> };
export type SettleResult = { order: PublicOrder; paid: boolean; pending: boolean };

const bad = (m: string, status = 400) => new AdminError(m, status);
const faMoney = (n: number) => `${Math.round(n).toLocaleString("fa-IR")} تومان`;

function latestAttempt(doc: OrderDoc): PayAttemptDoc | null {
  const list = doc.payAttempts || [];
  return list.length ? list[list.length - 1] : null;
}

async function reload(doc: OrderDocument): Promise<OrderDocument> {
  return ((await Order.findById(doc._id)) as OrderDocument | null) || doc;
}

function notifyPayment(doc: OrderDoc, paid: boolean) {
  if (paid) void notify("payPaid", doc.customer.phone, { orderNo: doc.orderNo, amount: faMoney(orderDue(doc)), ref: doc.payRef || "—" });
  else void notify("payFailed", doc.customer.phone, { orderNo: doc.orderNo, link: orderLink(doc.orderNo, doc.viewToken) });
}

interface VerifyOutcome {
  ok: boolean;
  /** خطای ارتباطی: نتیجه نامعلوم است */
  transient?: boolean;
  ref?: string;
  error?: string;
  code?: number;
}

/**
 * تنها جایی که سفارش با درگاه «پرداخت‌شده» می‌شود. چندبار صدا زدن (رفرش صفحه‌ی بازگشت، دو بازگشت
 * هم‌زمان، بررسی دوباره) امن است.
 */
async function settleAttempt(
  doc: OrderDocument,
  attempt: PayAttemptDoc,
  opts: {
    gateway: "aqayepardakht" | "zarinpal";
    callbackOk: boolean;
    force?: boolean;
    source: string;
    notify?: boolean;
    verify: () => Promise<VerifyOutcome>;
  }
): Promise<SettleResult> {
  const sendSms = opts.notify !== false;
  const transid = attempt.transid;
  const log = { kind: "order", orderNo: doc.orderNo, transid, amount: attempt.amount, sandbox: attempt.sandbox, source: opts.source };

  if (attempt.status === "paid") {
    paymentLog("info", "verify.duplicate", log);
    return { order: toPublicOrder(doc, { token: true }), paid: doc.paymentStatus === "paid", pending: false };
  }

  const markFailed = async (error: string, code?: number): Promise<SettleResult> => {
    await Order.updateOne(
      { _id: doc._id },
      { $set: { "payAttempts.$[a].status": "failed", "payAttempts.$[a].error": error.slice(0, 200) } },
      { arrayFilters: [{ "a.transid": transid, "a.status": { $ne: "paid" } }] }
    );
    /* فقط اگر همین آخرین تلاش است و سفارش هنوز پرداخت نشده */
    const res = await Order.updateOne({ _id: doc._id, paymentStatus: "unpaid", gatewayTransId: transid }, { $set: { paymentStatus: "failed" } });
    paymentLog("info", "verify.failed", { ...log, code, message: error });
    const fresh = await reload(doc);
    if (res.matchedCount && sendSms) notifyPayment(fresh, false);
    return { order: toPublicOrder(fresh, { token: true }), paid: fresh.paymentStatus === "paid", pending: false };
  };

  if (!opts.force && !opts.callbackOk) return markFailed("پرداخت توسط کاربر انجام نشد یا لغو شد");

  const v = await opts.verify();
  if (!v.ok && v.transient) {
    await Order.updateOne(
      { _id: doc._id },
      { $set: { "payAttempts.$[a].error": (v.error || "").slice(0, 200) } },
      { arrayFilters: [{ "a.transid": transid, "a.status": "pending" }] }
    );
    paymentLog("warn", "verify.transient", { ...log, message: v.error });
    const fresh = await reload(doc);
    return { order: toPublicOrder(fresh, { token: true }), paid: fresh.paymentStatus === "paid", pending: fresh.paymentStatus !== "paid" };
  }
  if (!v.ok) return markFailed(v.error || "تأیید پرداخت ناموفق بود", v.code);

  const ref = String(v.ref || "").slice(0, 64);
  const updated = (await Order.findOneAndUpdate(
    { _id: doc._id, paymentStatus: { $ne: "paid" } },
    {
      $set: {
        paymentStatus: "paid",
        payRef: ref,
        payVerifiedAt: new Date(),
        gateway: opts.gateway,
        "payAttempts.$[a].status": "paid",
        "payAttempts.$[a].trackingNumber": ref,
        "payAttempts.$[a].error": "",
      },
    },
    { returnDocument: "after", arrayFilters: [{ "a.transid": transid }] }
  )) as OrderDocument | null;

  if (updated) {
    paymentLog("info", "verify.paid", log);
    /* مشتری وسط پرداخت سفارش را لغو کرده بود: پولی که رسید به کیف پولش برمی‌گردد */
    if (updated.status === "cancelled") await refundCancelledOrderToWallet(updated, { includePaid: true });
    else {
      const { reReserveAfterPayment } = await import("./lifecycle");
      await reReserveAfterPayment(updated);
    }
    const fresh = await reload(updated);
    if (sendSms) notifyPayment(fresh, true);
    return { order: toPublicOrder(fresh, { token: true }), paid: true, pending: false };
  }

  /* سفارش همین حالا «پرداخت‌شده» است: یا بازگشت تکراری همین تلاش، یا پرداخت دوم با تراکنشی دیگر.
     شرط در خود کوئری است: فقط یک درخواست این تلاش را می‌گیرد (matchedCount). */
  const claimed = await Order.updateOne(
    { _id: doc._id, payAttempts: { $elemMatch: { transid, status: { $ne: "paid" } } } },
    { $set: { "payAttempts.$.status": "paid", "payAttempts.$.trackingNumber": ref } }
  );
  const fresh = await reload(doc);
  if (claimed.matchedCount) {
    await creditWallet({
      userId: fresh.userId,
      amount: attempt.amount,
      type: "refund",
      orderNo: fresh.orderNo,
      ref,
      note: `برگشت پرداخت تکراری سفارش ${fresh.orderNo}`,
      dedupe: `dup-pay:${transid}`,
    });
    paymentLog("warn", "verify.double_payment_refunded_to_wallet", log);
  } else {
    paymentLog("info", "verify.duplicate", log);
  }
  return { order: toPublicOrder(fresh, { token: true }), paid: true, pending: false };
}

function aqpVerify(attempt: PayAttemptDoc, trackingNumber: string) {
  return async (): Promise<VerifyOutcome> => {
    try {
      await aqayepardakhtVerify({ amountToman: attempt.amount, transid: attempt.transid, sandbox: attempt.sandbox });
      return { ok: true, ref: trackingNumber || attempt.trackingNumber || "" };
    } catch (err) {
      if (!(err instanceof AqayepardakhtError)) throw err;
      return { ok: false, transient: err.transient, error: err.message, code: err.code };
    }
  };
}

function zarinpalVerify(attempt: PayAttemptDoc) {
  return async (): Promise<VerifyOutcome> => {
    /* تراکنش آزمایشی فقط تا وقتی حالت آزمایشی روشن است؛ وگرنه سفارش واقعی بی‌پول «پرداخت‌شده» می‌شد */
    if (attempt.sandbox && !isZarinpalSandbox()) {
      return { ok: false, transient: false, error: "تراکنش آزمایشی (سندباکس) در حالت واقعی پذیرفته نمی‌شود" };
    }
    try {
      const r = await zarinpalVerifyPayment({ amountToman: attempt.amount, authority: attempt.transid });
      return { ok: true, ref: r.refId };
    } catch (err) {
      if (!(err instanceof ZarinpalError)) throw err;
      return { ok: false, transient: err.transient, error: err.message, code: err.code };
    }
  };
}

/* ---------- شروع پرداخت ---------- */

/**
 * پرداخت آنلاین سفارش ثبت‌شده (فقط صاحبش). اگر آخرین تلاش هنوز باز است، اول از درگاه می‌پرسد
 * (شاید پرداخت شده و بازگشتش گم شده) تا مشتری دوبار نپردازد. paymentUrl خالی یعنی همین حالا پرداخت شد.
 */
export async function startOnlinePaymentForOrder(orderNo: string, user: OrderUser, appUrl: string): Promise<{ order: PublicOrder; paymentUrl: string }> {
  const gateway = activeGateway();
  if (!gateway) throw bad("درگاه پرداخت روی سرور تنظیم نشده است", 503);
  const doc = (await findOrderDoc(orderNo)) as OrderDocument | null;
  if (!doc || !canViewOrder(doc, { user })) throw bad("سفارش پیدا نشد", 404);
  if (doc.paymentMethod !== "online") throw bad("این سفارش پرداخت آنلاین ندارد");
  if (doc.paymentStatus === "paid") throw bad("این سفارش قبلاً پرداخت شده است");
  if (doc.status === "cancelled") throw bad("سفارش لغو شده است");

  const last = latestAttempt(doc);
  if (gateway === "aqayepardakht" && last && last.status === "pending" && last.transid) {
    const r = await settleAttempt(doc, last, { gateway: "aqayepardakht", callbackOk: true, force: true, source: "retry", notify: false, verify: aqpVerify(last, "") });
    if (r.paid) return { order: r.order, paymentUrl: "" };
    if (r.pending) throw bad("وضعیت پرداخت قبلی هنوز از درگاه دریافت نشده؛ چند لحظه بعد دوباره تلاش کنید", 503);
  }

  const due = orderDue(doc);
  let transid: string;
  let paymentUrl: string;
  let sandbox = false;
  if (gateway === "aqayepardakht") {
    const created = await aqayepardakhtCreate({
      amountToman: due,
      appUrl,
      invoiceId: doc.orderNo,
      mobile: doc.customer.phone,
      description: `سفارش ${doc.orderNo} — نوراکو`,
    });
    transid = created.transid;
    paymentUrl = created.paymentUrl;
    sandbox = created.sandbox;
  } else {
    const config = getZarinpalConfig(appUrl);
    const { authority } = await zarinpalRequestPayment({ amountToman: due, description: `سفارش ${doc.orderNo} — نوراکو`, mobile: doc.customer.phone, orderId: doc.orderNo }, config);
    transid = authority;
    paymentUrl = zarinpalStartPayUrl(authority, config);
    sandbox = config.sandbox;
  }

  const attempt: PayAttemptDoc = { transid, amount: due, sandbox, status: "pending", trackingNumber: "", error: "", createdAt: new Date() };
  const saved = (await Order.findOneAndUpdate(
    { _id: doc._id, paymentStatus: { $ne: "paid" } },
    { $set: { gateway, gatewayTransId: transid, paymentStatus: "unpaid" }, $push: { payAttempts: attempt } },
    { returnDocument: "after" }
  )) as OrderDocument | null;
  if (!saved) throw bad("این سفارش قبلاً پرداخت شده است");
  paymentLog("info", "create.ok", { kind: "order", orderNo: doc.orderNo, transid, amount: due, sandbox });
  return { order: toPublicOrder(saved, { token: true }), paymentUrl };
}

/* ---------- بازگشت از درگاه ---------- */

async function findByTransid(transid: string) {
  if (!transid) return null;
  return (await Order.findOne({ "payAttempts.transid": transid })) as OrderDocument | null;
}

/**
 * بازگشت از آقای پرداخت. پارامترها فقط برای پیدا کردن تراکنش‌اند؛ پرداخت را verify ثابت می‌کند.
 * transid لازم است: شماره‌ی سفارش ترتیبی و قابل حدس است و به‌تنهایی هیچ تراکنشی را نشان نمی‌دهد
 * (وگرنه هر کسی با ?invoice_id= سفارش دیگران را «ناموفق» می‌کرد).
 */
export async function finalizeAqayepardakhtOrder(params: { transid: string; invoiceId?: string; status: string; trackingNumber?: string }): Promise<SettleResult> {
  const invoiceId = String(params.invoiceId || "").trim();
  const transid = String(params.transid || "").trim();
  const doc = transid ? await findByTransid(transid) : null;
  if (!doc) {
    paymentLog("warn", "callback.unknown_transaction", { kind: "order", transid, invoiceId });
    throw bad("سفارش این پرداخت پیدا نشد", 404);
  }
  if (invoiceId && invoiceId !== doc.orderNo) {
    paymentLog("warn", "callback.invoice_mismatch", { kind: "order", orderNo: doc.orderNo, transid, invoiceId });
    throw bad("اطلاعات بازگشت درگاه با سفارش هم‌خوانی ندارد", 400);
  }
  const attempt = (doc.payAttempts || []).find((a) => a.transid === transid);
  if (!attempt) throw bad("تراکنشی برای این سفارش ثبت نشده است", 404);
  return settleAttempt(doc, attempt, {
    gateway: "aqayepardakht",
    callbackOk: params.status === "1",
    source: "callback",
    verify: aqpVerify(attempt, String(params.trackingNumber || "")),
  });
}

/** بازگشت از زرین‌پال (Authority و Status=OK) */
export async function finalizeZarinpalCallback(authority: string, status: string): Promise<SettleResult> {
  const value = String(authority || "").trim();
  const doc = /^[A-Za-z0-9_-]{1,64}$/.test(value) ? await findByTransid(value) : null;
  if (!doc) {
    paymentLog("warn", "callback.unknown_transaction", { kind: "order", transid: value });
    throw bad("سفارش این پرداخت پیدا نشد", 404);
  }
  const attempt = (doc.payAttempts || []).find((a) => a.transid === value)!;
  return settleAttempt(doc, attempt, { gateway: "zarinpal", callbackOk: status === "OK", source: "callback", verify: zarinpalVerify(attempt) });
}

/* ---------- بررسی دوباره ---------- */

export const RECHECK_COOLDOWN_MS = 10_000;
const recheckAt = globalSingleton("orderRecheckAt", () => new Map<string, number>());

/** «بررسی دوباره‌ی پرداخت»: آخرین تراکنش سفارش را از خود درگاه می‌پرسد */
export async function recheckOrderPayment(
  orderNo: string,
  access: { user?: OrderUser | null; token?: string | null; staff?: boolean }
): Promise<SettleResult> {
  const doc = (await findOrderDoc(orderNo)) as OrderDocument | null;
  if (!doc || (!access.staff && !canViewOrder(doc, access))) throw bad("سفارش پیدا نشد", 404);
  if (doc.paymentStatus === "paid") return { order: toPublicOrder(doc, { token: true }), paid: true, pending: false };
  const attempt = latestAttempt(doc);
  if (!attempt) throw bad("این سفارش هنوز به درگاه پرداخت نرفته است");
  const last = recheckAt.get(doc.orderNo) || 0;
  if (!access.staff && Date.now() - last < RECHECK_COOLDOWN_MS) throw bad("چند ثانیه بعد دوباره بررسی کنید", 429);
  if (recheckAt.size > 5000) recheckAt.clear();
  recheckAt.set(doc.orderNo, Date.now());
  /* تلاشی که «ناموفق» ثبت شده هم دوباره پرسیده می‌شود؛ پاسخ درگاه ملاک است.
     (کپی دستی: زیرسند mongoose با spread کپی نمی‌شود) */
  const plain: PayAttemptDoc = {
    transid: attempt.transid,
    amount: attempt.amount,
    sandbox: attempt.sandbox,
    status: attempt.status === "paid" ? "paid" : "pending",
    trackingNumber: attempt.trackingNumber,
    error: attempt.error,
    createdAt: attempt.createdAt,
  };
  const gateway = doc.gateway === "zarinpal" ? "zarinpal" : "aqayepardakht";
  return settleAttempt(doc, plain, {
    gateway,
    callbackOk: true,
    force: true,
    source: access.staff ? "admin_recheck" : "customer_recheck",
    verify: gateway === "zarinpal" ? zarinpalVerify(plain) : aqpVerify(plain, ""),
  });
}
