import { adminWrite, readJson } from "@/lib/admin/http";
import { deleteFaq, moveFaq, updateFaq } from "@/lib/admin/content";

export const runtime = "nodejs";
type Ctx = { params: { id: string } };

/** بدنه‌ی { move: "up" | "down" } ترتیب را عوض می‌کند؛ بقیه‌ی بدنه ویرایش است */
export async function PATCH(req: Request, { params }: Ctx) {
  return adminWrite("content", async () => {
    const body = (await readJson(req)) as { move?: string };
    if (body && (body.move === "up" || body.move === "down")) {
      await moveFaq(params.id, body.move);
      return { ok: true };
    }
    return { faq: await updateFaq(params.id, body) };
  }, "ویرایش پرسش متداول", params.id);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return adminWrite("content", async () => {
    await deleteFaq(params.id);
    return { ok: true };
  }, "حذف پرسش متداول", params.id);
}
