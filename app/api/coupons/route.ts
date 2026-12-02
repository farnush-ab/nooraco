import { listOffersFor, previewCoupon } from "@/lib/sales/coupon-server";
import { customerRoute, publicRoute, readJson } from "@/lib/sales/http";

export const dynamic = "force-dynamic";

/** کدهای پیشنهادی: عمومی برای همه، شخصی و مشتری ثابت فقط برای خود مشتری */
export function GET() {
  return publicRoute(async (c) => ({ offers: await listOffersFor({ phone: c?.phone || null, userId: c?.id || null }) }));
}

/** پیش‌نمایش یک کد در سبد */
export function POST(req: Request) {
  return customerRoute(async (c) => {
    const body = (await readJson(req)) as { code?: unknown };
    return { offer: await previewCoupon(body?.code, { phone: c.phone, userId: c.id }) };
  });
}
