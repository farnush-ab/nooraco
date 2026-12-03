/* پرداخت‌ها و کیف پول در پنل: فهرست تلاش‌های درگاه (سفارش و شارژ)، بررسی دوباره، تنظیمات کیف پول */
import { AdminError } from "@/lib/admin-error";
import { invalidateStoreCache, getStoreSettings } from "@/lib/catalog-server";
import { toEnDigits } from "@/lib/phone";
import { Order } from "@/models/Order";
import { Settings } from "@/models/Settings";
import { User } from "@/models/User";
import { WalletTopup } from "@/models/Wallet";
import { recheckOrderPayment } from "@/lib/sales/payments";
import { sanitizeWalletSettings, type WalletSettings } from "@/lib/sales/wallet";
import { finalizeTopup } from "@/lib/sales/wallet-server";
import { asInput, ready } from "./common";

export interface PaymentRow {
  kind: "order" | "topup";
  /** شماره‌ی سفارش یا شناسه‌ی شارژ */
  ref: string;
  transid: string;
  phone: string;
  name: string;
  amount: number;
  status: "pending" | "paid" | "failed";
  sandbox: boolean;
  gateway: string;
  error: string;
  createdAt: string;
}

/** آخرین تلاش‌های درگاه، جدیدترین اول */
export async function listPayments(limit = 200): Promise<PaymentRow[]> {
  await ready();
  const [attempts, topups] = await Promise.all([
    Order.aggregate<{ orderNo: string; phone: string; name: string; gateway: string; a: { transid: string; amount: number; status: PaymentRow["status"]; sandbox: boolean; error: string; createdAt: Date } }>([
      { $match: { "payAttempts.0": { $exists: true } } },
      { $sort: { createdAt: -1 } },
      { $limit: limit },
      { $unwind: "$payAttempts" },
      { $project: { orderNo: 1, phone: "$customer.phone", name: "$customer.name", gateway: 1, a: "$payAttempts" } },
    ]),
    WalletTopup.find({ transid: { $ne: "" } }).sort({ createdAt: -1 }).limit(limit).lean(),
  ]);
  const names = new Map(
    (await User.find({ phone: { $in: topups.map((t) => t.phone) } }).select("phone name").lean()).map((u) => [u.phone, u.name || ""])
  );
  const rows: PaymentRow[] = [
    ...attempts.map((r) => ({
      kind: "order" as const,
      ref: r.orderNo,
      transid: r.a.transid,
      phone: r.phone,
      name: r.name || "",
      amount: r.a.amount,
      status: r.a.status,
      sandbox: !!r.a.sandbox,
      gateway: r.gateway || "",
      error: r.a.error || "",
      createdAt: new Date(r.a.createdAt).toISOString(),
    })),
    ...topups.map((t) => ({
      kind: "topup" as const,
      ref: t.invoiceId,
      transid: t.transid,
      phone: t.phone,
      name: names.get(t.phone) || "",
      amount: t.amount,
      status: (t.status === "verifying" ? "pending" : t.status) as PaymentRow["status"],
      sandbox: !!t.sandbox,
      gateway: t.gateway || "aqayepardakht",
      error: t.error || "",
      createdAt: (t.createdAt || new Date()).toISOString(),
    })),
  ];
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}

/** «بررسی دوباره» از پنل: از خود درگاه می‌پرسد */
export async function recheckPayment(raw: unknown): Promise<{ paid: boolean; pending: boolean }> {
  await ready();
  const input = asInput(raw);
  const ref = String(input.ref ?? "").slice(0, 40);
  if (input.kind === "order") {
    const r = await recheckOrderPayment(ref, { staff: true });
    return { paid: r.paid, pending: r.pending };
  }
  if (input.kind === "topup") {
    const t = await WalletTopup.findOne({ invoiceId: ref }).lean();
    if (!t || !t.transid) throw new AdminError("درخواست شارژ پیدا نشد", 404);
    const r = await finalizeTopup({ transid: t.transid, status: "1", force: true });
    return { paid: r.paid, pending: r.pending };
  }
  throw new AdminError("نوع پرداخت نامعتبر است", 400);
}

export async function getWalletSettings(): Promise<WalletSettings> {
  return (await getStoreSettings()).wallet;
}

const int = (v: unknown) => Number(toEnDigits(String(v ?? "")).replace(/[٬,\s]/g, ""));

/** تنظیمات کیف پول؛ مقدار بیرون از بازه رد می‌شود (نه اینکه بی‌صدا گرد شود) */
export async function saveWalletSettings(raw: unknown): Promise<WalletSettings> {
  await ready();
  const input = asInput(raw);
  const cur = await getWalletSettings();
  const pick = (k: keyof WalletSettings) => (k in input ? input[k] : cur[k]);
  const cashbackPercent = int(pick("cashbackPercent"));
  if (!Number.isInteger(cashbackPercent) || cashbackPercent < 0 || cashbackPercent > 30) throw new AdminError("درصد اعتبار هدیه باید عددی از ۰ تا ۳۰ باشد", 400);
  const minTopup = int(pick("minTopup"));
  if (!Number.isInteger(minTopup) || minTopup < 1000) throw new AdminError("حداقل شارژ دست‌کم ۱٬۰۰۰ تومان است", 400);
  const maxBalance = int(pick("maxBalance"));
  if (!Number.isInteger(maxBalance) || maxBalance < minTopup) throw new AdminError("سقف موجودی باید از حداقل شارژ بیشتر باشد", 400);
  const cashbackMax = int(pick("cashbackMax"));
  if (!Number.isInteger(cashbackMax) || cashbackMax < 0) throw new AdminError("سقف اعتبار هدیه نامعتبر است", 400);
  const wallet = sanitizeWalletSettings({
    enabled: typeof input.enabled === "boolean" ? input.enabled : cur.enabled,
    minTopup,
    maxBalance,
    cashbackPercent,
    cashbackMax,
    presets: Array.isArray(input.presets) ? (input.presets as number[]).map(int) : cur.presets,
  });
  await Settings.updateOne({ key: "store" }, { $set: { wallet } });
  invalidateStoreCache();
  return getWalletSettings();
}
