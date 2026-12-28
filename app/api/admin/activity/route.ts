import { adminRead } from "@/lib/admin/http";
import { listActivity, staffPerformance } from "@/lib/admin/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ?actor=&action=&target=&page= ؛ ?performance=30 گزارش عملکرد n روز */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  return adminRead("activity", async () => {
    if (p.get("performance")) return { performance: await staffPerformance(Number(p.get("performance")) || 30) };
    return listActivity({
      actor: p.get("actor") || undefined,
      action: p.get("action") || undefined,
      target: p.get("target") || undefined,
      page: Number(p.get("page")) || 1,
    });
  });
}
