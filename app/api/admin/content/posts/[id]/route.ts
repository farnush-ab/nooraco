import { adminWrite, readJson } from "@/lib/admin/http";
import { deletePost, updatePost } from "@/lib/admin/content";

export const runtime = "nodejs";
type Ctx = { params: { id: string } };

export async function PATCH(req: Request, { params }: Ctx) {
  return adminWrite("content", async () => ({ post: await updatePost(params.id, await readJson(req)) }), "ویرایش مقاله", params.id);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return adminWrite("content", async () => {
    await deletePost(params.id);
    return { ok: true };
  }, "حذف مقاله", params.id);
}
