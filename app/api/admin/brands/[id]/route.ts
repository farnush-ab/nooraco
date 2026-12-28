import { adminWrite, readJson } from "@/lib/admin/http";
import { deleteBrand, updateBrand } from "@/lib/admin/catalog-meta";

export const runtime = "nodejs";
type Ctx = { params: { id: string } };

export async function PATCH(req: Request, { params }: Ctx) {
  return adminWrite("brands", async () => ({ brand: await updateBrand(params.id, await readJson(req)) }), "ویرایش برند", params.id);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return adminWrite("brands", async () => {
    await deleteBrand(params.id);
    return { ok: true };
  }, "حذف برند", params.id);
}
