import { adminRead } from "@/lib/admin/http";
import { listMoves } from "@/lib/admin/inventory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  return adminRead("inventory", () => listMoves({ productId: sp.get("productId") || "", type: sp.get("type") || "", page: Number(sp.get("page")) || 1 }));
}
