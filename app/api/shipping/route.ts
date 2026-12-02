import { getStoreSettings } from "@/lib/catalog-server";
import { isProvince } from "@/lib/sales/provinces";
import { shippingOptionsFor } from "@/lib/sales/shipping";
import { publicRoute } from "@/lib/sales/http";
import { AdminError } from "@/lib/admin-error";

export const dynamic = "force-dynamic";

/** روش‌های ارسال برای یک استان (عمومی؛ صفحه‌ی محصول هم هزینه‌ی ارسال را نشان می‌دهد) */
export function GET(req: Request) {
  const province = new URL(req.url).searchParams.get("province") || "";
  return publicRoute(async () => {
    if (!isProvince(province)) throw new AdminError("استان را از فهرست انتخاب کنید", 400);
    const { shipping } = await getStoreSettings();
    return { methods: shippingOptionsFor(province, shipping), freeShippingOver: shipping.freeShippingOver };
  });
}
