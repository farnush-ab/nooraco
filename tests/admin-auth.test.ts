import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let A: typeof import("../lib/admin-auth");
let buildAdminState: typeof import("../lib/admin-state").buildAdminState;
let User: typeof import("../models/User").User;

before(async () => {
  db = await startTestDb();
  A = await import("../lib/admin-auth");
  ({ buildAdminState } = await import("../lib/admin-state"));
  ({ User } = await import("../models/User"));
});
after(async () => db.stop());

/** خطای پرتاب‌شده را برمی‌گرداند (و اگر پرتاب نشد، تست را می‌شکند). */
async function rejectsWith(p: Promise<unknown>): Promise<{ status: number; message: string }> {
  try {
    await p;
  } catch (err) {
    assert.ok(err instanceof A.AdminError, `expected AdminError, got ${String(err)}`);
    return err;
  }
  assert.fail("expected a rejection");
}

const session = (id: unknown) => ({ user: { id: String(id) } });

test("no session → 401", async () => {
  assert.equal((await rejectsWith(A.staffFromSession(null))).status, 401);
});

test("unknown user → 401", async () => {
  assert.equal((await rejectsWith(A.staffFromSession(session("64b000000000000000000000")))).status, 401);
});

test("customer → 403", async () => {
  const u = await User.create({ phone: "09121000001" });
  assert.equal((await rejectsWith(A.staffFromSession(session(u._id)))).status, 403);
});

test("owner demoted to customer mid-session is refused although the JWT still says owner", async () => {
  const u = await User.create({ phone: "09121000002", role: "owner" });
  const staff = await A.staffFromSession(session(u._id));
  assert.equal(staff.role, "owner");
  await User.updateOne({ _id: u._id }, { role: "customer" });
  assert.equal((await rejectsWith(A.staffFromSession(session(u._id)))).status, 403);
});

test("deactivated staff → 403", async () => {
  const u = await User.create({ phone: "09121000003", role: "sales", staffActive: false });
  assert.equal((await rejectsWith(A.staffFromSession(session(u._id)))).status, 403);
});

test("blocked staff → 403", async () => {
  const u = await User.create({ phone: "09121000004", role: "owner", blocked: true });
  assert.equal((await rejectsWith(A.staffFromSession(session(u._id)))).status, 403);
});

test("requireCan: catalog cannot change settings, owner can", async () => {
  const u = await User.create({ phone: "09121000005", role: "content" });
  const staff = await A.staffFromSession(session(u._id));
  assert.throws(() => A.requireCan(staff, "settings"), (e: unknown) => e instanceof A.AdminError && e.status === 403);
  assert.doesNotThrow(() => A.requireCan(staff, "products"));
  assert.throws(() => A.requireSection(staff, "orders"), (e: unknown) => e instanceof A.AdminError && e.status === 403);
});

test("admin state counts and sections follow the role", async () => {
  const u = await User.create({ phone: "09121000006", role: "content" });
  const s = await buildAdminState(await A.staffFromSession(session(u._id)));
  assert.equal(s.counts.products, 4);
  assert.equal(s.counts.categories, 7);
  assert.equal(s.counts.brands, 10);
  assert.equal(s.counts.machines, 1, "the JACK A5-AMH pilot");
  assert.equal(s.counts.customers, null);
  assert.equal(s.me.role, "content");
  assert.ok(!s.sections.includes("orders"));
  assert.ok(s.sections.includes("products"));
  assert.equal(s.settings.brand.name, "نوراکو");
});

test("adminErrorResponse maps AdminError to its status", async () => {
  const res = A.adminErrorResponse(new A.AdminError("x", 403));
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: "x" });
});

test("catalog role gets no customer count; owner does", async () => {
  const c = await User.create({ phone: "09121000007", role: "content" });
  const o = await User.create({ phone: "09121000008", role: "owner" });
  assert.equal((await buildAdminState(await A.staffFromSession(session(c._id)))).counts.customers, null);
  assert.equal(typeof (await buildAdminState(await A.staffFromSession(session(o._id)))).counts.customers, "number");
});

test("a Mongo duplicate-key error becomes a Persian 409, not a 500", async () => {
  const err = Object.assign(new Error("E11000 duplicate key error"), { code: 11000, keyPattern: { sku: 1 } });
  const res = A.adminErrorResponse(err);
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /تکراری/);
  const other = A.adminErrorResponse(Object.assign(new Error("E11000"), { code: 11000, keyPattern: { id: 1 } }));
  assert.equal(other.status, 409);
});

test("a staff record still holding a legacy role keeps working and the one-time migration renames it", async () => {
  const { migrateLegacyRoles } = await import("../lib/migrations");
  const legacy = await User.collection.insertOne({ phone: "09121000020", role: "catalog", staffActive: true, blocked: false, name: "قدیمی" });
  const staff = await A.staffFromSession(session(legacy.insertedId));
  assert.equal(staff.role, "content");
  await User.collection.insertOne({ phone: "09121000021", role: "orders", staffActive: true, blocked: false });
  await User.collection.insertOne({ phone: "09121000022", role: "support", staffActive: true, blocked: false });
  await migrateLegacyRoles();
  const roles = Object.fromEntries((await User.find({ phone: { $in: ["09121000020", "09121000021", "09121000022"] } }).lean()).map((u) => [u.phone, u.role]));
  assert.deepEqual(roles, { "09121000020": "content", "09121000021": "sales", "09121000022": "sales" });
});
