import { recheckTopup, startTopup } from "@/lib/sales/wallet-server";
import { customerRoute, readJson } from "@/lib/sales/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** { amount } → { paymentUrl, invoiceId }؛ یا { invoiceId } → بررسی دوباره‌ی همان شارژ */
export function POST(req: Request) {
  return customerRoute(async (c) => {
    const body = (await readJson(req)) as { amount?: unknown; invoiceId?: unknown };
    if (body?.invoiceId) return recheckTopup(c, String(body.invoiceId));
    const appUrl = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "") || new URL(req.url).origin;
    return startTopup({ id: c.id, phone: c.phone }, Number(body?.amount), appUrl);
  });
}
