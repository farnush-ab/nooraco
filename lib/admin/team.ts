/* منطق پنل برای تیم ادمین. قاعده‌ی اصلی: فروشگاه هیچ‌وقت بدون مالک فعال نمی‌ماند. */
import { AdminError } from "@/lib/admin-error";
import { normalizePhone } from "@/lib/phone";
import { STAFF_ROLES, isStaffRole, type StaffRole } from "@/lib/roles";
import type { StaffUser } from "@/lib/admin-auth";
import { User, type UserDoc } from "@/models/User";
import { asInput, ready, text } from "./common";
import { globalSingleton } from "@/lib/global-store";

export interface TeamMember {
  name: string;
  phone: string;
  role: StaffRole;
  active: boolean;
  /** کارشناس فنی: تأیید سازگاری و قطعات جایگزین */
  techExpert: boolean;
  lastLoginAt: string | null;
}

const EPOCH = new Date(0);

/** activeOwnersAfter = تعداد مالک‌های فعال بعد از تغییر؛ صفر → خطا */
export function assertOwnersRemain(activeOwnersAfter: number): void {
  if (activeOwnersAfter < 1) throw new AdminError("فروشگاه باید دست‌کم یک مالک فعال داشته باشد", 400);
}

const isActiveOwner = (u: Pick<UserDoc, "role" | "staffActive" | "blocked">) => u.role === "owner" && u.staffActive !== false && !u.blocked;

function toMember(u: UserDoc): TeamMember {
  const last = u.lastLoginAt ? new Date(u.lastLoginAt) : null;
  return {
    name: u.name || "",
    phone: u.phone,
    role: u.role as StaffRole,
    active: u.staffActive !== false,
    techExpert: u.techExpert === true,
    lastLoginAt: last && last.getTime() > EPOCH.getTime() ? last.toISOString() : null,
  };
}

function phoneOf(raw: unknown): string {
  const p = normalizePhone(String(raw ?? ""));
  if (!p) throw new AdminError("شماره موبایل معتبر نیست", 400);
  return p;
}

function roleOf(raw: unknown): StaffRole {
  if (!isStaffRole(String(raw ?? ""))) throw new AdminError("نقش نامعتبر است", 400);
  return raw as StaffRole;
}

async function otherActiveOwners(exceptPhone: string): Promise<number> {
  return User.countDocuments({ role: "owner", staffActive: { $ne: false }, blocked: { $ne: true }, phone: { $ne: exceptPhone } });
}

export async function listTeam(): Promise<TeamMember[]> {
  await ready();
  const users = await User.find({ role: { $in: [...STAFF_ROLES] } }).lean();
  const order = (r: string) => STAFF_ROLES.indexOf(r as StaffRole);
  return users
    .sort((a, b) => order(a.role) - order(b.role) || a.phone.localeCompare(b.phone))
    .map((u) => toMember(u as UserDoc));
}

export async function addMember(_actor: StaffUser, raw: unknown): Promise<TeamMember> {
  await ready();
  const input = asInput(raw);
  const name = text(input.name, 60, "نام", true);
  const phone = phoneOf(input.phone);
  const role = roleOf(input.role);
  const existing = await User.findOne({ phone }).lean();
  if (existing && isStaffRole(existing.role) && existing.staffActive !== false) {
    throw new AdminError("این شماره از قبل در تیم است", 409);
  }
  /* مسدودی مشتری را بی‌صدا برنمی‌داریم؛ تصمیمِ جدا لازم دارد */
  if (existing?.blocked) throw new AdminError("این شماره مسدود است؛ اول مسدودی‌اش را بردارید", 400);
  /* نامِ مشتریِ موجود عوض نمی‌شود (روی فاکتورها و سفارش‌هایش است)؛ نام فرم فقط برای کاربر تازه */
  const doc = await User.findOneAndUpdate(
    { phone },
    {
      $set: { role, staffActive: true, techExpert: input.techExpert === true, ...(existing?.name ? {} : { name }) },
      $setOnInsert: { phone, lastLoginAt: EPOCH },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();
  return toMember(doc as UserDoc);
}

/*
 * تغییرهایی که می‌توانند مالک فعال کم کنند پشت سر هم اجرا می‌شوند (قفل درون‌پروسه‌ای)، تا دو مالک که
 * هم‌زمان همدیگر را تعلیق می‌کنند هر دو «یک مالک دیگر هست» را نبینند. اپ یک پروسه است (یک کانتینر).
 */
const ownerLock = globalSingleton("owner-lock", () => ({ tail: Promise.resolve() as Promise<unknown> }));
function withOwnerLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = ownerLock.tail.then(fn, fn);
  ownerLock.tail = run.catch(() => undefined);
  return run;
}

export async function updateMember(actor: StaffUser, rawPhone: string, raw: unknown): Promise<TeamMember> {
  return withOwnerLock(() => updateMemberNow(actor, rawPhone, raw));
}

async function updateMemberNow(actor: StaffUser, rawPhone: string, raw: unknown): Promise<TeamMember> {
  await ready();
  const phone = phoneOf(rawPhone);
  const input = asInput(raw);
  const changesAccess = "role" in input || "active" in input;
  if (changesAccess && phone === actor.phone) throw new AdminError("نمی‌توانید نقش یا وضعیت خودتان را تغییر دهید", 400);

  const doc = await User.findOne({ phone }).lean();
  if (!doc || !isStaffRole(doc.role)) throw new AdminError("عضو تیم پیدا نشد", 404);
  const next = {
    role: "role" in input ? roleOf(input.role) : (doc.role as StaffRole),
    staffActive: "active" in input ? input.active === true : doc.staffActive !== false,
    blocked: !!doc.blocked,
  };
  if (isActiveOwner(doc) && !isActiveOwner(next)) assertOwnersRemain(await otherActiveOwners(phone));

  const set: Record<string, unknown> = { role: next.role, staffActive: next.staffActive };
  if ("name" in input) set.name = text(input.name, 60, "نام", true);
  if ("techExpert" in input) set.techExpert = input.techExpert === true;
  const updated = await User.findOneAndUpdate({ phone }, { $set: set }, { returnDocument: "after" }).lean();
  return toMember(updated as UserDoc);
}

/** حذف از تیم = بازگشت به مشتری */
export async function removeMember(actor: StaffUser, rawPhone: string): Promise<void> {
  return withOwnerLock(() => removeMemberNow(actor, rawPhone));
}

async function removeMemberNow(actor: StaffUser, rawPhone: string): Promise<void> {
  await ready();
  const phone = phoneOf(rawPhone);
  if (phone === actor.phone) throw new AdminError("نمی‌توانید نقش یا وضعیت خودتان را تغییر دهید", 400);
  const doc = await User.findOne({ phone }).lean();
  if (!doc || !isStaffRole(doc.role)) throw new AdminError("عضو تیم پیدا نشد", 404);
  if (isActiveOwner(doc)) assertOwnersRemain(await otherActiveOwners(phone));
  await User.updateOne({ phone }, { $set: { role: "customer", staffActive: true } });
}
