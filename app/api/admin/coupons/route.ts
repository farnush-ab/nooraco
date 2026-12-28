import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { createCoupon, listAllCoupons } from "@/lib/sales/coupon-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return adminRead("coupons", async () => ({ coupons: await listAllCoupons() }));
}

export async function POST(req: Request) {
  return adminWrite("coupons", async () => ({ coupon: await createCoupon(await readJson(req)) }), (r) => `ساخت کد تخفیف ${(r as { coupon: { code: string } }).coupon.code}`);
}
