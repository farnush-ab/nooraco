import { adminWrite, readJson } from "@/lib/admin/http";
import { moveBrand } from "@/lib/admin/catalog-meta";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  return adminWrite("brands", async () => {
    const { dir } = ((await readJson(req)) || {}) as { dir?: string };
    await moveBrand(params.id, dir === "down" ? "down" : "up");
    return { ok: true };
  }, "جابه‌جایی ترتیب برند", params.id);
}
