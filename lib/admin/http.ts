import { NextResponse } from "next/server";
import { adminErrorResponse, requireCan, requireSection, requireStaff, type StaffUser } from "@/lib/admin-auth";
import { AdminError } from "@/lib/admin-error";
import type { AdminSection, MutateAction } from "@/lib/roles";
import { logActivity } from "./audit";

/** بدنه‌ی JSON درخواست؛ خراب → ۴۰۰ */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AdminError("درخواست نامعتبر است", 400);
  }
}

/** شرح کار برای تاریخچه‌ی فعالیت: متن ثابت یا ساخته‌شده از نتیجه؛ null یعنی ثبت نشود */
export type ActivityNote = string | ((result: unknown) => string | null) | null;

/** کارمند به شکلی که منطق محصول/تأیید می‌خواهد */
export const actorOf = (u: StaffUser) => ({ phone: u.phone, name: u.name || "", role: u.role, techExpert: u.techExpert === true });

/**
 * route نوشتنی: نشست کارمند + اجازه‌ی action، ثبت در تاریخچه‌ی فعالیت، و خطاها به پاسخ فارسی.
 * فهرست action یعنی «دست‌کم یکی»؛ منطق، اجازه‌ی دقیق‌تر را خودش می‌سنجد.
 */
export async function adminWrite(action: MutateAction | MutateAction[], run: (user: StaffUser) => Promise<unknown>, note?: ActivityNote, target = "") {
  try {
    const user = await requireStaff();
    const actions = Array.isArray(action) ? action : [action];
    const allowed = actions.find((a) => {
      try {
        requireCan(user, a);
        return true;
      } catch {
        return false;
      }
    });
    if (!allowed) requireCan(user, actions[0]);
    const result = await run(user);
    const summary = note === undefined ? "تغییر ثبت شد" : typeof note === "function" ? note(result) : note;
    if (summary) await logActivity({ phone: user.phone, name: user.name, role: user.role }, allowed || actions[0], summary, target);
    return NextResponse.json(result);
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
