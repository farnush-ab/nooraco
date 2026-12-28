import { adminWrite, readJson } from "@/lib/admin/http";
import { deleteCoupon, updateCoupon } from "@/lib/sales/coupon-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: { code: string } }) {
  return adminWrite("coupons", async () => ({ coupon: await updateCoupon(params.code, await readJson(req)) }), "ویرایش کد تخفیف", params.code);
}

export async function DELETE(_req: Request, { params }: { params: { code: string } }) {
  return adminWrite("coupons", async () => {
    await deleteCoupon(params.code);
    return { ok: true };
  }, "حذف کد تخفیف", params.code);
}
