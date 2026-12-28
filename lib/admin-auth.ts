import { NextResponse } from "next/server";
import { isValidObjectId } from "mongoose";
import { getAuthSession } from "@/lib/session";
import { dbConnect } from "@/lib/mongodb";
import { ensureSeeded } from "@/lib/seed";
import { canAccessSection, canMutate, normalizeRole, type AdminSection, type MutateAction, type StaffRole } from "@/lib/roles";
import { User, type UserDoc } from "@/models/User";

import { AdminError } from "@/lib/admin-error";

export { AdminError };

export type StaffUser = UserDoc & { id: string; role: StaffRole };

/**
 * کارمندِ نشست را از دیتابیس می‌خواند — نه از JWT. نقشی که در توکن مانده (مثلاً
 * مالکی که تنزل داده شده یا غیرفعال شده) هیچ اعتباری ندارد.
 */
export async function staffFromSession(session: { user?: { id?: string } } | null): Promise<StaffUser> {
  const id = session?.user?.id;
  if (!id) throw new AdminError("وارد حساب نشده‌اید", 401);
  await dbConnect();
  await ensureSeeded();
  const user = isValidObjectId(id) ? await User.findById(id) : null;
  if (!user) throw new AdminError("حساب پیدا نشد", 401);
  if (user.blocked) throw new AdminError("این حساب مسدود است", 403);
  const role = normalizeRole(user.role);
  if (!role || user.staffActive === false) {
    throw new AdminError("به پنل مدیریت دسترسی ندارید", 403);
  }
  return Object.assign(user, { id: String(user._id), role });
}

export async function requireStaff(): Promise<StaffUser> {
  return staffFromSession(await getAuthSession());
}

export function requireCan(user: StaffUser, action: MutateAction) {
  if (!canMutate(user.role, action)) {
    throw new AdminError("اجازه‌ی این کار را ندارید", 403);
  }
}

/** دیدن یک بخش (نه تغییر دادن آن) */
export function requireSection(user: StaffUser, ...sections: AdminSection[]) {
  if (!sections.some((s) => canAccessSection(user.role, s))) {
    throw new AdminError("به این بخش دسترسی ندارید", 403);
  }
}

export function adminErrorResponse(err: unknown) {
  if (err instanceof AdminError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  /* خطاهای دامنه‌ای پیام فارسی و یک status عددی دارند؛ همان را برمی‌گردانیم. */
  const status = (err as { status?: unknown })?.status;
  if (err instanceof Error && typeof status === "number" && status >= 400 && status < 600) {
    return NextResponse.json({ error: err.message }, { status });
  }
  /* دو درخواست هم‌زمان به یک ایندکس یکتا خوردند (E11000): برخورد است، نه خطای سرور */
  const dup = err as { code?: number; keyPattern?: Record<string, unknown> };
  if (dup?.code === 11000) {
    const message = dup.keyPattern && "sku" in dup.keyPattern ? "کد قطعه تکراری است" : "همین الان ثبت شد؛ صفحه را تازه کنید و دوباره تلاش کنید (تکراری)";
    return NextResponse.json({ error: message }, { status: 409 });
  }
  console.error(err);
  return NextResponse.json({ error: "خطای داخلی سرور" }, { status: 500 });
}
