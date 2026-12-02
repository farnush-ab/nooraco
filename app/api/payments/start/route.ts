import { startOnlinePaymentForOrder } from "@/lib/sales/payments";
import { customerRoute, readJson } from "@/lib/sales/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function appUrlFrom(req: Request) {
  return (process.env.NEXTAUTH_URL || "").replace(/\/$/, "") || new URL(req.url).origin;
}

/** { orderNo } → { paymentUrl, order }؛ paymentUrl خالی یعنی همین حالا پرداخت شد */
export function POST(req: Request) {
  return customerRoute(async (c) => {
    const body = (await readJson(req)) as { orderNo?: unknown };
    return startOnlinePaymentForOrder(String(body?.orderNo ?? "").slice(0, 20), c, appUrlFrom(req));
  });
}
