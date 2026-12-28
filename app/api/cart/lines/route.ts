import { publicRoute, readJson } from "@/lib/sales/http";
import { hydrateLines } from "@/lib/sales/b2b";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** { lines: [{productId, variantId, qty}] } → ردیف‌های آماده‌ی سبد (خرید دوباره، فهرست ذخیره‌شده) */
export function POST(req: Request) {
  return publicRoute(async () => hydrateLines(((await readJson(req)) as { lines?: unknown })?.lines));
}
