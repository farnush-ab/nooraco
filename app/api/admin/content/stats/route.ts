import { adminWrite, readJson } from "@/lib/admin/http";
import { saveStats } from "@/lib/admin/content";

export const runtime = "nodejs";

export async function PUT(req: Request) {
  return adminWrite("content", async () => ({ stats: await saveStats(await readJson(req)) }), "ویرایش آمار صفحه‌ی اصلی");
}
