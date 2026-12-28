import { adminWrite, readJson } from "@/lib/admin/http";
import { deleteMachine, updateMachine } from "@/lib/admin/catalog-meta";

export const runtime = "nodejs";
type Ctx = { params: { id: string } };

export async function PATCH(req: Request, { params }: Ctx) {
  return adminWrite("machines", async () => ({ machine: await updateMachine(params.id, await readJson(req)) }), "ویرایش مدل چرخ", params.id);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return adminWrite("machines", async () => ({ ok: true, ...(await deleteMachine(params.id)) }), "حذف مدل چرخ", params.id);
}
