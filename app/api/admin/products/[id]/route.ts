import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { deleteProduct, getProduct, updateProduct } from "@/lib/admin/products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: { id: string } };

export async function GET(_req: Request, { params }: Ctx) {
  return adminRead("products", async () => ({ product: await getProduct(params.id) }));
}

export async function PATCH(req: Request, { params }: Ctx) {
  return adminWrite("products", async () => ({ product: await updateProduct(params.id, await readJson(req)) }));
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return adminWrite("products", async () => {
    await deleteProduct(params.id);
    return { ok: true };
  });
}
