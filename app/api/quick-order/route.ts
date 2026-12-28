import { publicRoute, readJson } from "@/lib/sales/http";
import { resolveQuickOrder } from "@/lib/sales/b2b";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** { text } — هر خط «کد تعداد» → ردیف‌های آماده‌ی سبد و کدهای پیدانشده */
export function POST(req: Request) {
  return publicRoute(async () => resolveQuickOrder(((await readJson(req)) as { text?: unknown })?.text));
}
