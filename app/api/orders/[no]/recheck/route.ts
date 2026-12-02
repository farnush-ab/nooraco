import { recheckOrderPayment } from "@/lib/sales/payments";
import { publicRoute } from "@/lib/sales/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** «بررسی دوباره‌ی پرداخت»: صاحب سفارش با نشست یا با لینک پیامک (?t=) */
export function POST(req: Request, { params }: { params: { no: string } }) {
  const token = (new URL(req.url).searchParams.get("t") || "").slice(0, 64) || null;
  return publicRoute(async (c) => {
    const r = await recheckOrderPayment(params.no, { user: c, token });
    return { order: r.order, paid: r.paid, pending: r.pending };
  });
}
