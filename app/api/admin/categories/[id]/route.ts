import { adminWrite, readJson } from "@/lib/admin/http";
import { deleteCategory, updateCategory } from "@/lib/admin/catalog-meta";

export const runtime = "nodejs";
type Ctx = { params: { id: string } };

export async function PATCH(req: Request, { params }: Ctx) {
  return adminWrite("categories", async () => ({ category: await updateCategory(params.id, await readJson(req)) }), "ویرایش دسته‌بندی", params.id);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return adminWrite("categories", async () => {
    await deleteCategory(params.id);
    return { ok: true };
  }, "حذف دسته‌بندی", params.id);
}
