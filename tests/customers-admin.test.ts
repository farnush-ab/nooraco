import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";
import { ADDRESS, makeCustomer, seedSalesProducts, setSettings } from "./helpers/sales";

let db: Awaited<ReturnType<typeof startTestDb>>;
let A: typeof import("../lib/admin/customers");
before(async () => {
  db = await startTestDb();
  process.env.AQAYEPARDAKHT_SANDBOX = "1";
  delete process.env.IPPANEL_API_KEY;
  A = await import("../lib/admin/customers");
  await (await import("../lib/seed")).ensureSeeded();
  await seedSalesProducts();
  await setSettings({ "features.onlinePay": true });
});
after(async () => db.stop());
const staff = { phone: "09120000000", name: "مدیر" };

test("customers: spent counts only paid, non-cancelled orders; filters", async () => {
  const O = await import("../lib/sales/orders");
  const { Order } = await import("../models/Order");
  const u = await makeCustomer({ name: "رضا کارگاه" });
  const a = await O.createOrder({ lines: [{ productId: "t-belt", qty: 1 }], address: ADDRESS, shippingMethod: "post", pay: "online" }, u);
  const b = await O.createOrder({ lines: [{ productId: "t-belt", qty: 2 }], address: ADDRESS, shippingMethod: "post", pay: "online" }, u);
  await O.createOrder({ lines: [{ productId: "t-belt", qty: 3 }], shippingMethod: "pickup", pay: "cod" }, u);
  await Order.updateOne({ orderNo: a.orderNo }, { $set: { paymentStatus: "paid" } });
  await Order.updateOne({ orderNo: b.orderNo }, { $set: { paymentStatus: "paid", status: "cancelled" } });
  const row = (await A.listCustomers({ q: "کارگاه" })).items[0];
  assert.equal(row.orders, 2);
  assert.equal(row.spent, a.total);

  const R = await import("../lib/sales/requests");
  const H = await import("../lib/sales/http");
  const c = await H.customerFromSession({ user: { id: (await makeCustomer()).id } });
  await R.requestWholesale(c, { shopName: "تولیدی ستاره", city: "تهران" });
  const pending = await A.listCustomers({ filter: "pending" });
  assert.deepEqual(pending.items.map((x) => x.phone), [c.phone]);
  assert.equal(pending.pendingWholesale, 1);
  const done = (await A.customerAction(c.phone, { action: "wholesale", approve: true, percent: 12 }, staff)).customer;
  assert.deepEqual([done.customerType, done.wholesalePercent], ["wholesale", 12]);
  assert.equal((await A.listCustomers({ filter: "wholesale" })).total, 1);
  const blocked = (await A.customerAction(c.phone, { action: "block", blocked: true }, staff)).customer;
  assert.equal(blocked.blocked, true);
  await assert.rejects(A.customerAction("09120000000", { action: "block", blocked: true }, staff), /تیم ادمین/);
});

test("group change: owner applies, sales goes to the manager's queue, approval applies it", async () => {
  const Ap = await import("../lib/admin/approvals");
  const u = await makeCustomer({ name: "خیاطی نو" });
  const sales = { phone: "09120000009", name: "فروش", role: "sales" };
  const owner = { phone: "09120000001", name: "مدیر", role: "owner" };
  const r = await A.customerAction(u.phone, { action: "group", type: "wholesale", percent: "۸" }, sales);
  assert.ok(r.pending, "sales cannot change the group directly");
  assert.equal(r.customer.customerType, "retail");
  /* پاسخ مثبت فروش به درخواست عمده هم به صف می‌رود */
  const viaRequest = await A.customerAction(u.phone, { action: "wholesale", approve: true, percent: 9 }, sales);
  assert.ok(viaRequest.pending);
  const queue = (await Ap.listChangeRequests("pending")).filter((x) => x.kind === "customer" && x.productId === u.phone);
  assert.equal(queue.length, 1, "the newer proposal replaces the older one");
  assert.deepEqual(queue[0].changes, { customerType: "wholesale", wholesalePercent: 9 });
  await Ap.decideChange(owner, queue[0].id, { decision: "approve" });
  const after = await A.customerDetail(u.phone);
  assert.deepEqual([after.customerType, after.wholesalePercent], ["wholesale", 9]);
  /* مدیر مستقیم برمی‌گرداند؛ تکرار همان گروه خطاست */
  const back = await A.customerAction(u.phone, { action: "group", type: "retail" }, owner);
  assert.equal(back.pending, null);
  assert.equal(back.customer.customerType, "retail");
  await assert.rejects(A.customerAction(u.phone, { action: "group", type: "retail" }, owner), /تغییری نکرده/);
  await assert.rejects(A.customerAction(u.phone, { action: "group", type: "wholesale", percent: 70 }, owner), /۰ تا ۵۰/);
});

test("wholesale suggestion follows the store rule and only lists retail customers", async () => {
  const O = await import("../lib/sales/orders");
  const { Order } = await import("../models/Order");
  const u = await makeCustomer({ name: "پیشنهادی" });
  const o = await O.createOrder({ lines: [{ productId: "t-belt", qty: 1 }], shippingMethod: "pickup", pay: "cod" }, u);
  await Order.updateOne({ orderNo: o.orderNo }, { $set: { paymentStatus: "paid" } });
  await setSettings({ wholesale: { minOrders: 0, minSpend: 0 } });
  assert.equal((await A.listCustomers({ q: "پیشنهادی" })).items[0].suggestWholesale, false, "no rule, no suggestion");
  await setSettings({ wholesale: { minOrders: 1, minSpend: 0 } });
  const list = await A.listCustomers({ filter: "suggested" });
  assert.ok(list.items.some((x) => x.phone === u.phone));
  assert.ok(list.items.every((x) => x.customerType === "retail" && x.suggestWholesale));
  assert.ok(list.suggestedWholesale >= 1);
  assert.equal((await A.customerDetail(u.phone)).paidOrders, 1);
  await setSettings({ wholesale: { minOrders: 0, minSpend: 0 } });
});

test("part requests inbox: six statuses, assignee, timeline, WhatsApp intake", async () => {
  const R = await import("../lib/sales/requests");
  const H = await import("../lib/sales/http");
  const P = await import("../lib/admin/part-requests");
  const O = await import("../lib/sales/orders");
  const { User } = await import("../models/User");
  const owner = { phone: "09120000001", name: "مدیر", role: "owner" };
  await User.updateOne({ phone: "09120000077" }, { $set: { phone: "09120000077", name: "انبار علی", role: "warehouse", staffActive: true } }, { upsert: true });
  const u = await makeCustomer({ name: "کارگاه نو" });
  const c = await H.customerFromSession({ user: { id: u.id } });
  const r = await R.createPartRequest(c, { machine: "JACK A5-AMH", description: "دندانه", images: [] });
  const list = await A.listPartRequests({ status: "new" });
  assert.equal(list.items[0].no, r.no);
  assert.ok((list.counts.new || 0) >= 1 && (list.counts.open || 0) >= 1);
  assert.ok(list.staff.some((s) => s.phone === "09120000077"), "warehouse can be assigned");

  /* اولین قدم، مسئول را هم تعیین می‌کند */
  const rev = await P.partRequestAction(r.no, { action: "status", status: "reviewing" }, owner);
  assert.deepEqual([rev.status, rev.staffLabel, rev.assignee.phone], ["reviewing", "در حال بررسی", owner.phone]);
  await assert.rejects(P.partRequestAction(r.no, { action: "status", status: "reviewing" }, owner), /تغییری نکرده/);
  const assigned = await P.partRequestAction(r.no, { action: "assign", phone: "09120000077" }, owner);
  assert.equal(assigned.assignee.name, "انبار علی");
  await assert.rejects(P.partRequestAction(r.no, { action: "assign", phone: "09121112222" }, owner), /عضو تیم/);
  assert.equal((await A.listPartRequests({ status: "open", mine: "09120000077" })).items[0].no, r.no);

  const id = await P.partRequestAction(r.no, { action: "status", status: "identified", productId: "t-belt" }, owner);
  assert.equal(id.productId, "t-belt");
  await assert.rejects(P.partRequestAction(r.no, { action: "status", status: "identified", productId: "nope" }, owner), /پیدا نشد/);
  const quoted = await P.partRequestAction(r.no, { action: "status", status: "quoted", answer: "موجود است", quotedPrice: "۱۲۰٬۰۰۰" }, owner);
  assert.deepEqual([quoted.quotedPrice, quoted.answer], [120_000, "موجود است"]);
  await assert.rejects(P.partRequestAction(r.no, { action: "status", status: "ordered", orderNo: "N000" }, owner), /پیدا نشد/);
  const order = await O.createOrder({ lines: [{ productId: "t-belt", qty: 1 }], shippingMethod: "pickup", pay: "cod" }, u);
  const done = await P.partRequestAction(r.no, { action: "status", status: "ordered", orderNo: order.orderNo.toLowerCase() }, owner);
  assert.equal(done.orderNo, order.orderNo);
  const noted = await P.partRequestAction(r.no, { action: "note", kind: "whatsapp", text: "عکس پلاک چرخ را فرستاد" }, owner);
  assert.deepEqual(
    noted.timeline.map((t) => t.kind),
    ["created", "status", "assign", "status", "status", "status", "whatsapp"]
  );
  /* مشتری برچسب خودش را می‌بیند، نه یادداشت‌ها */
  const mine = (await R.listPartRequestsForUser(c)).find((x) => x.no === r.no)!;
  assert.equal(mine.statusLabel, "سفارش ثبت شد");
  assert.equal("timeline" in mine, false);
  await assert.rejects(A.partRequestAction(r.no, { action: "x" }, staff), /نامعتبر/);
});

test("staff intake from WhatsApp links to an existing account by phone", async () => {
  const P = await import("../lib/admin/part-requests");
  const R = await import("../lib/sales/requests");
  const H = await import("../lib/sales/http");
  const owner = { phone: "09120000001", name: "مدیر", role: "owner" };
  const u = await makeCustomer({ name: "خیاطی واتساپی" });
  await assert.rejects(P.createStaffPartRequest(owner, { source: "site", phone: u.phone, description: "x" }), /منبع/);
  await assert.rejects(P.createStaffPartRequest(owner, { source: "whatsapp", phone: "12", description: "x" }), /موبایل/);
  const r = await P.createStaffPartRequest(owner, { source: "whatsapp", phone: u.phone, machine: "JUKI", description: "ماکو", summary: "گفت ماکوی فلزی می‌خواهد" });
  assert.deepEqual([r.source, r.hasAccount, r.name, r.assignee.phone], ["whatsapp", true, "خیاطی واتساپی", owner.phone]);
  assert.deepEqual(r.timeline.map((t) => t.kind), ["created", "whatsapp"]);
  const c = await H.customerFromSession({ user: { id: u.id } });
  assert.ok((await R.listPartRequestsForUser(c)).some((x) => x.no === r.no), "customer sees it in the account");
  const guest = await P.createStaffPartRequest(owner, { source: "phone", phone: "09351234567", description: "سوزن" });
  assert.equal(guest.hasAccount, false);
});
