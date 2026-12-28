/* صف تأیید مدیر برای تغییرهای حساس: قیمت (عادی، عمده، پله‌ها، بهای تمام‌شده) و حذف محصول. */
import { isValidObjectId } from "mongoose";
import { AdminError } from "@/lib/admin-error";
import type { Product } from "@/lib/catalog-types";
import { ChangeRequest, type ChangeKind, type ChangeRequestDoc, type ChangeStatus } from "@/models/ChangeRequest";
import { logActivity } from "./audit";
import { ready, text } from "./common";
import type { ProductActor } from "./products";

export interface ChangeRequestT {
  id: string;
  kind: ChangeKind;
  status: ChangeStatus;
  productId: string;
  productName: string;
  sku: string;
  changes: Record<string, unknown>;
  before: Record<string, unknown>;
  requestedBy: { phone: string; name: string; role: string };
  requestedAt: string;
  decidedBy: string;
  decidedAt: string | null;
  note: string;
}

const toT = (d: ChangeRequestDoc & { _id: unknown }): ChangeRequestT => ({
  id: String(d._id),
  kind: d.kind,
  status: d.status,
  productId: d.productId,
  productName: d.productName,
  sku: d.sku,
  changes: d.changes || {},
  before: d.before || {},
  requestedBy: { phone: d.requestedBy?.phone || "", name: d.requestedBy?.name || "", role: d.requestedBy?.role || "" },
  requestedAt: new Date(d.requestedAt).toISOString(),
  decidedBy: d.decidedBy || "",
  decidedAt: d.decidedAt ? new Date(d.decidedAt).toISOString() : null,
  note: d.note || "",
});

const who = (a: ProductActor) => ({ phone: a.phone, name: a.name || "", role: a.role });

/** پیشنهاد تازه‌ی قیمت برای یک محصول، پیشنهاد معلق قبلی همان محصول را کنار می‌گذارد */
export async function requestPriceChange(actor: ProductActor, product: Product, changes: Record<string, unknown>): Promise<ChangeRequestT> {
  await ready();
  await ChangeRequest.updateMany(
    { productId: product.id, kind: "price", status: "pending" },
    { $set: { status: "rejected", decidedBy: "سیستم", decidedAt: new Date(), note: "پیشنهاد تازه‌تری جایش را گرفت" } }
  );
  const before = Object.fromEntries(Object.keys(changes).map((k) => [k, (product as unknown as Record<string, unknown>)[k] ?? null]));
  const doc = await ChangeRequest.create({
    kind: "price",
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    changes,
    before,
    requestedBy: who(actor),
    requestedAt: new Date(),
  });
  return toT(doc.toObject());
}

export async function requestDelete(actor: ProductActor, product: Product): Promise<ChangeRequestT> {
  await ready();
  const existing = await ChangeRequest.findOne({ productId: product.id, kind: "delete", status: "pending" }).lean();
  if (existing) return toT(existing);
  const doc = await ChangeRequest.create({
    kind: "delete",
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    requestedBy: who(actor),
    requestedAt: new Date(),
  });
  return toT(doc.toObject());
}

/** تغییر گروه مشتری (عادی/عمده و درصد) توسط غیرمدیر */
export async function requestCustomerGroup(
  actor: ProductActor,
  customer: { phone: string; name: string; customerType: string; wholesalePercent: number },
  changes: { customerType: "retail" | "wholesale"; wholesalePercent: number }
): Promise<ChangeRequestT> {
  await ready();
  await ChangeRequest.updateMany(
    { productId: customer.phone, kind: "customer", status: "pending" },
    { $set: { status: "rejected", decidedBy: "سیستم", decidedAt: new Date(), note: "پیشنهاد تازه‌تری جایش را گرفت" } }
  );
  const doc = await ChangeRequest.create({
    kind: "customer",
    productId: customer.phone,
    productName: customer.name || customer.phone,
    sku: customer.phone,
    changes,
    before: { customerType: customer.customerType, wholesalePercent: customer.wholesalePercent },
    requestedBy: who(actor),
    requestedAt: new Date(),
  });
  return toT(doc.toObject());
}

export async function listChangeRequests(status: ChangeStatus | "all" = "pending", limit = 100): Promise<ChangeRequestT[]> {
  await ready();
  const docs = await ChangeRequest.find(status === "all" ? {} : { status })
    .sort({ requestedAt: -1 })
    .limit(Math.min(200, limit))
    .lean();
  return docs.map(toT);
}

export async function pendingCount(): Promise<number> {
  await ready();
  return ChangeRequest.countDocuments({ status: "pending" });
}

/** تأیید یا رد توسط مدیر. تأیید قیمت از همان مسیر ویرایش می‌گذرد (اعتبارسنجی + تاریخچه‌ی قیمت). */
export async function decideChange(owner: ProductActor, id: string, body: unknown): Promise<ChangeRequestT> {
  await ready();
  if (owner.role !== "owner") throw new AdminError("فقط مدیر تأیید می‌کند", 403);
  if (!isValidObjectId(id)) throw new AdminError("درخواست پیدا نشد", 404);
  const b = (body && typeof body === "object" ? body : {}) as { decision?: unknown; note?: unknown };
  if (b.decision !== "approve" && b.decision !== "reject") throw new AdminError("تصمیم نامعتبر است", 400);
  const note = text(b.note, 200, "یادداشت");
  /* برداشتن اتمی: دو کلیک یا دو مدیر هم‌زمان یک درخواست را دوبار اجرا نکنند */
  const req = await ChangeRequest.findOneAndUpdate(
    { _id: id, status: "pending" },
    { $set: { status: b.decision === "approve" ? "approved" : "rejected", decidedBy: owner.name || owner.phone, decidedAt: new Date(), note } },
    { returnDocument: "before" }
  ).lean();
  if (!req) throw new AdminError("این درخواست قبلاً تعیین تکلیف شده است", 409);

  if (b.decision === "approve") {
    const { updateProduct, deleteProduct } = await import("./products");
    try {
      if (req.kind === "price") await updateProduct(req.productId, req.changes, owner, { requestedBy: req.requestedBy?.name || req.requestedBy?.phone });
      else if (req.kind === "customer") {
        const { applyCustomerGroup } = await import("./customers");
        const c = req.changes as { customerType: "retail" | "wholesale"; wholesalePercent: number };
        await applyCustomerGroup(req.productId, c.customerType, c.wholesalePercent);
      } else await deleteProduct(req.productId);
    } catch (err) {
      /* اعمال نشد (مثلاً محصول حذف شده): درخواست به حالت معلق برمی‌گردد تا مدیر رد کند */
      await ChangeRequest.updateOne({ _id: id }, { $set: { status: "pending", decidedBy: "", decidedAt: null, note: "" } });
      throw err;
    }
  }
  await logActivity(
    { phone: owner.phone, name: owner.name, role: owner.role },
    "approvals",
    `${b.decision === "approve" ? "تأیید" : "رد"} ${req.kind === "price" ? "تغییر قیمت" : req.kind === "customer" ? "تغییر گروه مشتری" : "حذف"} «${req.productName}»`,
    req.productId
  );
  const after = await ChangeRequest.findById(id).lean();
  return toT(after!);
}
