import { publicRoute, readJson } from "@/lib/sales/http";
import { quoteCart } from "@/lib/sales/quote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** { lines, couponCode?, province?, shippingMethod? } → مبلغ سبد با قیمت‌های زنده (با ورود: تخفیف عمده و کیف پول) */
export function POST(req: Request) {
  return publicRoute(async (c) => {
    const b = (await readJson(req)) as { lines?: unknown; couponCode?: unknown; province?: unknown; shippingMethod?: unknown };
    return quoteCart(b?.lines, {
      userId: c?.id || null,
      couponCode: typeof b?.couponCode === "string" ? b.couponCode : "",
      province: typeof b?.province === "string" ? b.province : "",
      shippingMethod: typeof b?.shippingMethod === "string" ? b.shippingMethod : "",
    });
  });
}
