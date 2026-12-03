import { adminRead } from "@/lib/admin/http";
import { listOrders } from "@/lib/admin/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return adminRead("orders", async () => {
    const p = new URL(req.url).searchParams;
    return listOrders({ q: p.get("q") || "", filter: p.get("filter") || "", page: Number(p.get("page")) || 1, pageSize: Number(p.get("pageSize")) || 20 });
  });
}
