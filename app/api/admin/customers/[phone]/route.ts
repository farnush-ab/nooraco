import { adminErrorResponse } from "@/lib/admin-auth";
import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { customerAction, customerDetail, type CustomerActionResult } from "@/lib/admin/customers";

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
  const kind = (body as { action?: unknown })?.action;
  const action = kind === "wholesale" || kind === "group" ? "customers.wholesale" : "customers";
  return adminWrite(
    action,
    async (u) => customerAction(params.phone, body, { phone: u.phone, name: u.name, role: u.role }),
    (r) => {
      const { customer, pending } = r as CustomerActionResult;
      const who = customer.name || customer.phone;
      if (pending) return `پیشنهاد تغییر گروه «${who}» برای تأیید مدیر`;
      if (kind === "group" || kind === "wholesale") return `گروه مشتری «${who}»: ${customer.customerType === "wholesale" ? `عمده ${customer.wholesalePercent.toLocaleString("fa-IR")}٪` : "عادی"}`;
      return kind === "block" ? `${customer.blocked ? "مسدود کردن" : "رفع مسدودی"} «${who}»` : `اقدام روی مشتری «${who}»`;
    },
    params.phone
  );
}
