import { adminWrite, readJson } from "@/lib/admin/http";
import { createCategory } from "@/lib/admin/catalog-meta";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return adminWrite("categories", async () => ({ category: await createCategory(await readJson(req)) }), "افزودن دسته‌بندی");
}
