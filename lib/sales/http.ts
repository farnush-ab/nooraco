/* routeهای مشتری: نشست → مشتری از دیتابیس (نه از JWT)، و خطاها به پاسخ فارسی با status */
import { NextResponse } from "next/server";
import { isValidObjectId } from "mongoose";
import { adminErrorResponse } from "@/lib/admin-auth";
import { AdminError } from "@/lib/admin-error";
import { dbConnect } from "@/lib/mongodb";
import { ensureSeeded } from "@/lib/seed";
import { getAuthSession } from "@/lib/session";
import { User, type UserDoc } from "@/models/User";

export { readJson } from "@/lib/admin/http";

type SessionLike = { user?: { id?: string } } | null;

/**
 * منبع نشست. پیش‌فرض next-auth؛ تست‌ها جایش یک تابع ساده می‌گذارند چون getServerSession
 * بیرون از درخواست واقعی Next کار نمی‌کند.
 */
export const sessionSource: { get: () => Promise<SessionLike> } = {
  get: () => getAuthSession() as Promise<SessionLike>,
};

export type Customer = UserDoc & { id: string };

export async function customerFromSession(session: SessionLike): Promise<Customer> {
  const id = session?.user?.id;
  if (!id) throw new AdminError("ابتدا وارد حساب شوید", 401);
  await dbConnect();
  await ensureSeeded();
  const user = isValidObjectId(id) ? await User.findById(id) : null;
  if (!user) throw new AdminError("ابتدا وارد حساب شوید", 401);
  if (user.blocked) throw new AdminError("این حساب مسدود است", 403);
  return Object.assign(user, { id: String(user._id) });
}

/** نشست اختیاری: بدون ورود null؛ حساب مسدود همچنان ۴۰۳ */
async function optionalCustomer(): Promise<Customer | null> {
  const session = await sessionSource.get();
  return session?.user?.id ? customerFromSession(session) : null;
}

/** route که ورود لازم دارد */
export async function customerRoute(run: (c: Customer) => Promise<unknown>) {
  try {
    return NextResponse.json(await run(await customerFromSession(await sessionSource.get())));
  } catch (err) {
    return adminErrorResponse(err);
  }
}

/** route که بدون ورود هم کار می‌کند */
export async function publicRoute(run: (c: Customer | null) => Promise<unknown>) {
  try {
    return NextResponse.json(await run(await optionalCustomer()));
  } catch (err) {
    return adminErrorResponse(err);
  }
}
