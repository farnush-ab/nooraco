import { adminWrite, readJson } from "@/lib/admin/http";
import { createBrand } from "@/lib/admin/catalog-meta";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return adminWrite("brands", async () => ({ brand: await createBrand(await readJson(req)) }), "افزودن برند");
}
