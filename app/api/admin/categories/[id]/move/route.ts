import { adminWrite, readJson } from "@/lib/admin/http";
import { moveCategory } from "@/lib/admin/catalog-meta";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  return adminWrite("categories", async () => {
    const { dir } = ((await readJson(req)) || {}) as { dir?: string };
    await moveCategory(params.id, dir === "down" ? "down" : "up");
    return { ok: true };
  }, "جابه‌جایی ترتیب دسته‌بندی", params.id);
}
