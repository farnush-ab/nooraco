import { actorOf, adminWrite, readJson } from "@/lib/admin/http";
import { stockAction, type InventoryItem } from "@/lib/admin/inventory";
import { STOCK_MOVE_LABEL } from "@/models/StockMove";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: { id: string } };

/** ورود، خروج یا اصلاح شمارش */
export async function POST(req: Request, { params }: Ctx) {
  let type: keyof typeof STOCK_MOVE_LABEL = "adjust";
  return adminWrite(
    "inventory",
    async (u) => {
      const body = (await readJson(req)) as { type?: string };
      if (body?.type === "in" || body?.type === "out") type = body.type;
      return stockAction(actorOf(u), params.id, body);
    },
    (r) => {
      const it = r as InventoryItem;
      return `${STOCK_MOVE_LABEL[type]} «${it.name}» — موجودی ${it.stock.toLocaleString("fa-IR")}`;
    },
    params.id
  );
}
