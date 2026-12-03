import { NextResponse } from "next/server";
import { parseAqpCallback } from "@/lib/aqayepardakht";
import { paymentLog } from "@/lib/payment-log";
import { finalizeAqayepardakhtOrder } from "@/lib/sales/payments";
import { finalizeTopup, isTopupInvoice, isTopupTransid } from "@/lib/sales/wallet-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* آقای پرداخت بعد از پرداخت کاربر را به این آدرس برمی‌گرداند (GET یا فرم POST):
     transid, tracking_number, status ("1" موفق), invoice_id, cardnumber
   invoice_id که با W شروع شود شارژ کیف پول است، بقیه شماره سفارش (N…).
   هیچ‌کدام قابل اعتماد نیستند؛ «پرداخت شد» را فقط verify سمت سرور ثابت می‌کند.
   مقصد ریدایرکت فقط از شماره‌ی سفارشِ خود دیتابیس ساخته می‌شود، نه از پارامترهای درگاه، و هیچ‌وقت
   viewToken ندارد: مشتری (که برای سفارش وارد شده) سفارش را با نشست خودش می‌بیند. */

function appUrlFrom(req: Request) {
  const env = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
  return env || new URL(req.url).origin;
}

function redirect(req: Request, path: string) {
  /* 303 تا مرورگر بعد از POST درگاه صفحه را با GET باز کند */
  const res = NextResponse.redirect(new URL(path, appUrlFrom(req)), 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

async function readParams(req: Request): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  new URL(req.url).searchParams.forEach((v, k) => (out[k] = v));
  if (req.method === "POST") {
    try {
      const ct = req.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        const j = (await req.json()) as Record<string, unknown>;
        for (const [k, v] of Object.entries(j)) out[k] = String(v ?? "");
      } else {
        const form = await req.formData();
        form.forEach((v, k) => (out[k] = typeof v === "string" ? v : ""));
      }
    } catch {
      /* بدنه‌ی خراب: با پارامترهای آدرس ادامه می‌دهیم */
    }
  }
  return out;
}

const isDomainError = (err: unknown) => typeof (err as { status?: unknown })?.status === "number";

async function handle(req: Request) {
  const { transid, invoiceId, status, trackingNumber } = parseAqpCallback(await readParams(req));
  if (!transid && !invoiceId) {
    paymentLog("warn", "callback.missing_params", { source: req.method });
    return redirect(req, "/account?pay=failed");
  }

  if (isTopupInvoice(invoiceId) || (!invoiceId && (await isTopupTransid(transid)))) {
    try {
      const { paid, pending, topup } = await finalizeTopup({ transid, invoiceId, status, trackingNumber });
      const q = new URLSearchParams({ wallet: paid ? "ok" : pending ? "pending" : "failed", amount: String(topup.amount) });
      return redirect(req, `/account?${q}`);
    } catch (err) {
      if (!isDomainError(err)) paymentLog("error", "callback.error", { kind: "topup", invoiceId, transid, message: err instanceof Error ? err.message : "" });
      return redirect(req, "/account?wallet=failed");
    }
  }

  try {
    const { order, paid, pending } = await finalizeAqayepardakhtOrder({ transid, invoiceId, status, trackingNumber });
    const q = new URLSearchParams({ pay: paid ? "ok" : pending ? "pending" : "failed" });
    return redirect(req, `/account/orders/${encodeURIComponent(order.orderNo)}?${q}`);
  } catch (err) {
    if (!isDomainError(err)) paymentLog("error", "callback.error", { kind: "order", invoiceId, transid, message: err instanceof Error ? err.message : "" });
    return redirect(req, "/account?pay=failed");
  }
}

export function GET(req: Request) {
  return handle(req);
}

export function POST(req: Request) {
  return handle(req);
}
