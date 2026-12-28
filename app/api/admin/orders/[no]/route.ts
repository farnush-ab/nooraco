import { adminErrorResponse } from "@/lib/admin-auth";
import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { adminOrderAction, getAdminOrder } from "@/lib/admin/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { no: string } }) {
  return adminRead("orders", async () => ({ order: await getAdminOrder(params.no) }));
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
  return adminWrite(action, async (u) => ({ order: await adminOrderAction(params.no, body, { phone: u.phone, name: u.name }) }), (r) => `سفارش ← ${(r as { order: { statusLabel: string } }).order.statusLabel}`, params.no);
}
