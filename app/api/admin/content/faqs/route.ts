import { adminWrite, readJson } from "@/lib/admin/http";
import { createFaq } from "@/lib/admin/content";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return adminWrite("content", async () => ({ faq: await createFaq(await readJson(req)) }), "افزودن پرسش متداول");
}
