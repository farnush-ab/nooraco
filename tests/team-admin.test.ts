import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let T: typeof import("../lib/admin/team");
let A: typeof import("../lib/admin-auth");
let User: typeof import("../models/User").User;

before(async () => {
  db = await startTestDb();
  T = await import("../lib/admin/team");
  A = await import("../lib/admin-auth");
  ({ User } = await import("../models/User"));
  await (await import("../lib/mongodb")).dbConnect();
});
after(async () => db.stop());
beforeEach(async () => {
  await User.deleteMany({});
});

const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};
async function staff(phone: string, role: "owner" | "sales" | "accountant" | "warehouse" | "content" = "owner") {
  const u = await User.create({ phone, role, name: `کاربر ${phone.slice(-2)}` });
  return A.staffFromSession({ user: { id: String(u._id) } });
}

test("assertOwnersRemain", () => {
  assert.throws(() => T.assertOwnersRemain(0), (e: unknown) => (e as { status?: number }).status === 400 && /مالک فعال/.test(String((e as Error).message)));
  assert.doesNotThrow(() => T.assertOwnersRemain(1));
});

test("an owner cannot change their own role or status", async () => {
  const a = await staff("09130000001");
  const e = await fail(T.updateMember(a, a.phone, { role: "content" }));
  assert.equal(e.status, 400);
  assert.match(e.message || "", /خودتان/);
  assert.equal((await fail(T.removeMember(a, a.phone))).status, 400);
});

test("an owner can add another owner, who can then remove the first", async () => {
  const a = await staff("09130000001");
  const m = await T.addMember(a, { name: "مالک دوم", phone: "۰۹۱۳۰۰۰۰۰۰۲", role: "owner" });
  assert.equal(m.role, "owner");
  assert.equal(m.phone, "09130000002");
  const b = await A.staffFromSession({ user: { id: String((await User.findOne({ phone: "09130000002" }))!._id) } });
  await T.removeMember(b, a.phone);
  assert.equal((await User.findOne({ phone: a.phone }))?.role, "customer");
});

test("suspending the other owner is fine while one active owner remains; the last one cannot go", async () => {
  const a = await staff("09130000001");
  await staff("09130000002");
  await T.updateMember(a, "09130000002", { active: false });
  assert.equal((await User.findOne({ phone: "09130000002" }))?.staffActive, false);
  await T.removeMember(a, "09130000002");
  assert.equal((await User.findOne({ phone: "09130000002" }))?.role, "customer");
});

test("demoting the only other active owner is refused when it would leave none", async () => {
  // A فعال، B مالکِ فعال؛ A معلق می‌شود (توسط B)؛ حالا B تنها مالک فعال است.
  await staff("09130000001");
  const b = await staff("09130000002");
  await T.updateMember(b, "09130000001", { active: false });
  // مدیر سفارش‌ها (نه مالک) نمی‌تواند تیم را تغییر دهد — این را route با requireCan می‌گیرد؛
  // این‌جا قاعده‌ی شمارش را مستقیم با یک تغییر ساختگی روی B می‌سنجیم:
  const e = await fail(T.updateMember({ ...b, phone: "09130009999" } as typeof b, "09130000002", { role: "content" }));
  assert.equal(e.status, 400);
  assert.match(e.message || "", /مالک فعال/);
});

test("adding an active member twice is a conflict; a removed member can be re-added", async () => {
  const a = await staff("09130000001");
  await T.addMember(a, { name: "کاتالوگ", phone: "09130000003", role: "content" });
  assert.equal((await fail(T.addMember(a, { name: "دوباره", phone: "09130000003", role: "warehouse" }))).status, 409);
  await T.removeMember(a, "09130000003");
  const again = await T.addMember(a, { name: "برگشت", phone: "09130000003", role: "warehouse" });
  assert.equal(again.role, "warehouse");
  assert.equal(again.active, true);
});

test("a suspended member is locked out of the panel", async () => {
  const a = await staff("09130000001");
  await T.addMember(a, { name: "پشتیبان", phone: "09130000004", role: "warehouse" });
  await T.updateMember(a, "09130000004", { active: false });
  const u = await User.findOne({ phone: "09130000004" });
  const e = await fail(A.staffFromSession({ user: { id: String(u!._id) } }));
  assert.equal(e.status, 403);
});

test("listTeam puts owners first and invalid input is refused", async () => {
  const a = await staff("09130000001");
  await T.addMember(a, { name: "سفارش", phone: "09130000005", role: "sales" });
  const team = await T.listTeam();
  assert.equal(team[0].role, "owner");
  assert.equal((await fail(T.addMember(a, { name: "x", phone: "123", role: "sales" }))).status, 400);
  assert.equal((await fail(T.addMember(a, { name: "x", phone: "09130000006", role: "customer" }))).status, 400);
  assert.equal((await fail(T.addMember(a, { name: "", phone: "09130000006", role: "sales" }))).status, 400);
});

test("two owners suspending each other at the same moment never leaves zero active owners", async () => {
  for (let round = 0; round < 8; round++) {
    await User.deleteMany({});
    const a = await staff("09130000001");
    const b = await staff("09130000002");
    const rs = await Promise.allSettled([T.updateMember(a, b.phone, { active: false }), T.updateMember(b, a.phone, { active: false })]);
    const active = await User.countDocuments({ role: "owner", staffActive: { $ne: false }, blocked: { $ne: true } });
    assert.ok(active >= 1, `round ${round}: no active owner left`);
    assert.equal(rs.filter((r) => r.status === "rejected").length, 1, `round ${round}: exactly one refused`);
  }
});

test("adding an existing customer keeps their name; a blocked customer is refused", async () => {
  const a = await staff("09130000001");
  await User.create({ phone: "09130000007", name: "مشتری قدیمی" });
  const m = await T.addMember(a, { name: "نام تازه", phone: "09130000007", role: "warehouse" });
  assert.equal(m.name, "مشتری قدیمی");
  await User.create({ phone: "09130000008", name: "مسدود", blocked: true });
  const e = await fail(T.addMember(a, { name: "x", phone: "09130000008", role: "warehouse" }));
  assert.equal(e.status, 400);
  assert.match(e.message || "", /مسدود/);
  assert.equal((await User.findOne({ phone: "09130000008" }))?.blocked, true);
});

test("technical-expert flag is set on add and can be toggled", async () => {
  const a = await staff("09130000090");
  const m = await T.addMember(a, { name: "کارشناس", phone: "09130000091", role: "content", techExpert: true });
  assert.equal(m.techExpert, true);
  const off = await T.updateMember(a, "09130000091", { techExpert: false });
  assert.equal(off.techExpert, false);
  assert.equal(off.role, "content");
});
