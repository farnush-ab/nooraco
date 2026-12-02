import { NextResponse } from "next/server";
import { adminErrorResponse, requireCan, requireSection, requireStaff, type StaffUser } from "@/lib/admin-auth";
import { AdminError } from "@/lib/admin-error";
import type { AdminSection, MutateAction } from "@/lib/roles";

/** بدنه‌ی JSON درخواست؛ خراب → ۴۰۰ */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AdminError("درخواست نامعتبر است", 400);
  }
}

/** route نوشتنی: نشست کارمند + اجازه‌ی action، و خطاها به پاسخ فارسی */
export async function adminWrite(action: MutateAction, run: (user: StaffUser) => Promise<unknown>) {
  try {
    const user = await requireStaff();
    requireCan(user, action);
    return NextResponse.json(await run(user));
  } catch (err) {
    return adminErrorResponse(err);
  }
}

/** route خواندنی: نشست کارمند + دیدن بخش */
export async function adminRead(section: AdminSection, run: (user: StaffUser) => Promise<unknown>) {
  try {
    const user = await requireStaff();
    requireSection(user, section);
    return NextResponse.json(await run(user));
  } catch (err) {
    return adminErrorResponse(err);
  }
}
