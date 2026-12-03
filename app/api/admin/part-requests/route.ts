import { adminRead } from "@/lib/admin/http";
import { listPartRequests } from "@/lib/admin/customers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return adminRead("part-requests", async () => {
    const p = new URL(req.url).searchParams;
    return listPartRequests({ status: p.get("status") || "", page: Number(p.get("page")) || 1 });
  });
}
