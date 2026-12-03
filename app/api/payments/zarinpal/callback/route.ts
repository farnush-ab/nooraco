import { NextResponse } from "next/server";
import { paymentLog } from "@/lib/payment-log";
import { finalizeZarinpalCallback } from "@/lib/sales/payments";
import { finalizeTopup, isTopupTransid } from "@/lib/sales/wallet-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* زرین‌پال (درگاه پشتیبان) با Authority و Status=OK|NOK برمی‌گرداند */
function redirect(req: Request, path: string) {
  const base = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "") || new URL(req.url).origin;
  const res = NextResponse.redirect(new URL(path, base), 303);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const authority = (url.searchParams.get("Authority") || url.searchParams.get("authority") || "").trim();
  const status = (url.searchParams.get("Status") || url.searchParams.get("status") || "").trim();
  if (!authority) return redirect(req, "/account?pay=failed");
  /* شارژ کیف پول با زرین‌پال */
  if (/^[A-Za-z0-9_-]{1,64}$/.test(authority) && (await isTopupTransid(authority))) {
    try {
      const { paid, pending, topup } = await finalizeTopup({ transid: authority, status: status === "OK" ? "1" : "0" });
      return redirect(req, `/account?${new URLSearchParams({ wallet: paid ? "ok" : pending ? "pending" : "failed", amount: String(topup.amount) })}`);
    } catch {
      return redirect(req, "/account?wallet=failed");
    }
  }
  try {
    const { order, paid, pending } = await finalizeZarinpalCallback(authority, status);
    const q = new URLSearchParams({ pay: paid ? "ok" : pending ? "pending" : "failed" });
    return redirect(req, `/account/orders/${encodeURIComponent(order.orderNo)}?${q}`);
  } catch (err) {
    if (typeof (err as { status?: unknown })?.status !== "number") {
      paymentLog("error", "callback.error", { kind: "order", transid: authority.slice(0, 64), message: err instanceof Error ? err.message : "" });
    }
    return redirect(req, "/account?pay=failed");
  }
}
