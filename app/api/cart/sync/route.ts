import { publicRoute, readJson } from "@/lib/sales/http";
import { syncCart } from "@/lib/sales/b2b";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** سبد مرورگر → حساب مشتری (برای سبد رهاشده). مهمان: بی‌اثر، بدون خطا. */
export async function POST(req: Request) {
  const body = await readJson(req);
  return publicRoute((c) => syncCart(c, body));
}
