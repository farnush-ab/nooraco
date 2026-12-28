import { adminRead } from "@/lib/admin/http";
import { hideOrderCost, listOrders } from "@/lib/admin/orders";
import { canSeeCost } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return adminRead("orders", async (u) => {
    const p = new URL(req.url).searchParams;
    const r = await listOrders({ q: p.get("q") || "", filter: p.get("filter") || "", page: Number(p.get("page")) || 1, pageSize: Number(p.get("pageSize")) || 20 });
    return canSeeCost(u.role) ? r : { ...r, items: r.items.map(hideOrderCost) };
  });
}
