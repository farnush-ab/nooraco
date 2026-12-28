import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { createCoupon, listAllCoupons } from "@/lib/sales/coupon-server";
import { productLinks } from "@/lib/admin/products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return adminRead("coupons", async () => {
    const coupons = await listAllCoupons();
    /* نام کالاهای محدودشده، برای فرم */
    return { coupons, links: await productLinks(coupons.flatMap((c) => c.products || [])) };
  });
}

export async function POST(req: Request) {
  return adminWrite("coupons", async () => ({ coupon: await createCoupon(await readJson(req)) }), (r) => `ساخت کد تخفیف ${(r as { coupon: { code: string } }).coupon.code}`);
}
