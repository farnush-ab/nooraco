import { adminErrorResponse } from "@/lib/admin-auth";
import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { customerAction, customerDetail } from "@/lib/admin/customers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { phone: string } }) {
  return adminRead("customers", async () => ({ customer: await customerDetail(params.phone) }));
}

/** عمده روی پول اثر دارد و اجازه‌ی جدا دارد */
export async function PATCH(req: Request, { params }: { params: { phone: string } }) {
  let body: unknown;
  try {
    body = await readJson(req);
  } catch (err) {
    return adminErrorResponse(err);
  }
  const action = (body as { action?: unknown })?.action === "wholesale" ? "customers.wholesale" : "customers";
  return adminWrite(action, async (u) => ({ customer: await customerAction(params.phone, body, { phone: u.phone, name: u.name }) }), `اقدام روی مشتری: ${String((body as { action?: unknown })?.action ?? "ویرایش")}`, params.phone);
}
