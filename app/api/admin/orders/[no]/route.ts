import { adminErrorResponse } from "@/lib/admin-auth";
import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { adminOrderAction, getAdminOrder, hideOrderCost } from "@/lib/admin/orders";
import { canSeeCost } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { no: string } }) {
  return adminRead("orders", async (u) => {
    const order = await getAdminOrder(params.no);
    return { order: canSeeCost(u.role) ? order : hideOrderCost(order) };
  });
}

/** { action: advance | tracking | cancel | markPaid | recheck, ... } — لغو اجازه‌ی جدا دارد */
export async function PATCH(req: Request, { params }: { params: { no: string } }) {
  let body: unknown;
  try {
    body = await readJson(req);
  } catch (err) {
    return adminErrorResponse(err);
  }
  const action = (body as { action?: unknown })?.action === "cancel" ? "orders.cancel" : "orders";
  return adminWrite(action, async (u) => {
      const order = await adminOrderAction(params.no, body, { phone: u.phone, name: u.name });
      return { order: canSeeCost(u.role) ? order : hideOrderCost(order) };
    }, (r) => `سفارش ← ${(r as { order: { statusLabel: string } }).order.statusLabel}`, params.no);
}
