import { adminWrite, readJson } from "@/lib/admin/http";
import { saveBrand, saveFeatures, saveTax, saveWholesaleRules } from "@/lib/admin/settings";

export const runtime = "nodejs";

/** بدنه: { brand?, features?, tax?, wholesale? } */
export async function PATCH(req: Request) {
  return adminWrite("settings", async () => {
    const body = ((await readJson(req)) || {}) as { brand?: unknown; features?: unknown; tax?: unknown; wholesale?: unknown };
    return {
      ...(body.brand !== undefined ? { brand: await saveBrand(body.brand) } : {}),
      ...(body.features !== undefined ? { features: await saveFeatures(body.features) } : {}),
      ...(body.tax !== undefined ? { tax: await saveTax(body.tax) } : {}),
      ...(body.wholesale !== undefined ? { wholesale: await saveWholesaleRules(body.wholesale) } : {}),
    };
  }, "ویرایش تنظیمات فروشگاه");
}
