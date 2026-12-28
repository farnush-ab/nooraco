import { adminWrite, readJson } from "@/lib/admin/http";
import { saveBrand, saveFeatures } from "@/lib/admin/settings";

export const runtime = "nodejs";

/** بدنه: { brand? , features? } */
export async function PATCH(req: Request) {
  return adminWrite("settings", async () => {
    const body = ((await readJson(req)) || {}) as { brand?: unknown; features?: unknown };
    return {
      ...(body.brand !== undefined ? { brand: await saveBrand(body.brand) } : {}),
      ...(body.features !== undefined ? { features: await saveFeatures(body.features) } : {}),
    };
  }, "ویرایش تنظیمات فروشگاه");
}
