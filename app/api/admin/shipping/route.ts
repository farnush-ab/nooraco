import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { getShippingSettings, saveShippingSettings } from "@/lib/sales/shipping-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return adminRead("shipping", async () => ({ shipping: await getShippingSettings() }));
}

export async function PUT(req: Request) {
  return adminWrite("shipping", async () => ({ shipping: await saveShippingSettings(await readJson(req)) }), "ویرایش روش‌های ارسال");
}
