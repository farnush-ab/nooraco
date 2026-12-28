import { adminWrite, readJson } from "@/lib/admin/http";
import { createMachine } from "@/lib/admin/catalog-meta";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return adminWrite("machines", async () => ({ machine: await createMachine(await readJson(req)) }), "افزودن مدل چرخ");
}
