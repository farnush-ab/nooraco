/* مرکز درخواست قطعه در پنل (سند ۳.۰، بخش ۹): شش وضعیت، کارشناس مسئول، خط زمانی و ثبت گفت‌وگوی واتساپ/تلفن.
   هیچ ردی پاک نمی‌شود؛ هر تغییر یک خط در timeline است. */
import { AdminError } from "@/lib/admin-error";
import {
  OPEN_PART_REQUEST_STATUSES,
  PART_REQUEST_SOURCES,
  PART_REQUEST_STATUS_LABEL,
  isPartRequestStatus,
  type PartRequestSource,
  type PartRequestStatus,
  type TimelineEntry,
  type TimelineKind,
} from "@/lib/part-request-types";
import { normalizePhone, toEnDigits } from "@/lib/phone";
import { canAccessSection, isStaffRole, type StaffRole } from "@/lib/roles";
import { notify } from "@/lib/sms";
import { escapeRegex } from "@/lib/text";
import { Order } from "@/models/Order";
import { PartRequest, type PartRequestDoc } from "@/models/PartRequest";
import { Product } from "@/models/Product";
import { User } from "@/models/User";
import { nextPartRequestNo, partRequestImages, toPublicPartRequest, type PublicPartRequest } from "@/lib/sales/requests";
import { asInput, ready, text } from "./common";

export interface PartRequestActor {
  phone: string;
  name?: string;
  role?: string;
}

export interface AdminPartRequest extends PublicPartRequest {
  /** برچسب پنل (نه برچسب مشتری) */
  staffLabel: string;
  source: PartRequestSource;
  assignee: { phone: string; name: string };
  hasAccount: boolean;
  timeline: TimelineEntry[];
  updatedAt: string;
}

export interface StaffOption {
  phone: string;
  name: string;
}

const who = (a: PartRequestActor) => a.name || a.phone;

function toAdmin(d: PartRequestDoc & { _id: unknown }): AdminPartRequest {
  const base = toPublicPartRequest(d as never);
  return {
    ...base,
    staffLabel: PART_REQUEST_STATUS_LABEL[base.status],
    source: (PART_REQUEST_SOURCES as readonly string[]).includes(d.source) ? d.source : "site",
    assignee: { phone: d.assignee?.phone || "", name: d.assignee?.name || "" },
    hasAccount: !!d.userId,
    timeline: (d.timeline || []).map((t) => ({ at: new Date(t.at).toISOString(), by: t.by || "", kind: t.kind, text: t.text || "", ...(t.status ? { status: t.status } : {}) })),
    updatedAt: new Date(d.updatedAt || d.createdAt || Date.now()).toISOString(),
  };
}

/** کارشناس‌هایی که بخش درخواست قطعه را می‌بینند (برای انتخاب مسئول) */
export async function partRequestStaff(): Promise<StaffOption[]> {
  await ready();
  const users = await User.find({ role: { $ne: "customer" }, staffActive: { $ne: false }, blocked: { $ne: true } }).select("phone name role").lean();
  return users
    .filter((u) => isStaffRole(u.role) && canAccessSection(u.role as StaffRole, "part-requests"))
    .map((u) => ({ phone: u.phone, name: u.name || u.phone }))
    .sort((a, b) => a.name.localeCompare(b.name, "fa"));
}

export type PartRequestView = PartRequestStatus | "open" | "all";

export async function listPartRequests(query: { status?: string; q?: string; mine?: string; page?: number; pageSize?: number }) {
  await ready();
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(query.pageSize) || 20)));
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const view: PartRequestView = isPartRequestStatus(query.status) ? query.status : query.status === "all" ? "all" : "open";
  const filter: Record<string, unknown> = view === "all" ? {} : view === "open" ? { status: { $in: OPEN_PART_REQUEST_STATUSES } } : { status: view };
  if (query.mine) filter["assignee.phone"] = query.mine;
  const q = toEnDigits(String(query.q || "")).trim().slice(0, 40);
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    const phone = normalizePhone(q);
    filter.$or = [{ no: re }, { name: re }, { machine: re }, { description: re }, { phone: phone || re }];
  }
  const [docs, total, counts, staff] = await Promise.all([
    PartRequest.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    PartRequest.countDocuments(filter),
    PartRequest.aggregate<{ _id: PartRequestStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    partRequestStaff(),
  ]);
  const byStatus = Object.fromEntries(counts.map((c) => [c._id, c.n])) as Partial<Record<PartRequestStatus, number>>;
  const open = OPEN_PART_REQUEST_STATUSES.reduce((n, s) => n + (byStatus[s] || 0), 0);
  return { items: docs.map(toAdmin), total, page, pageSize, view, counts: { ...byStatus, open }, staff };
}

export async function getPartRequest(no: string): Promise<AdminPartRequest> {
  await ready();
  const doc = await PartRequest.findOne({ no: String(no || "") }).lean();
  if (!doc) throw new AdminError("درخواست پیدا نشد", 404);
  return toAdmin(doc);
}

/** تیم درخواستی را که از واتساپ، تلفن یا حضوری رسیده ثبت می‌کند؛ اگر شماره حساب دارد به همان حساب وصل می‌شود */
export async function createStaffPartRequest(actor: PartRequestActor, raw: unknown): Promise<AdminPartRequest> {
  await ready();
  const input = asInput(raw);
  const source = input.source as PartRequestSource;
  if (!(PART_REQUEST_SOURCES as readonly string[]).includes(source) || source === "site") throw new AdminError("منبع درخواست را انتخاب کنید", 400);
  const phone = normalizePhone(String(input.phone ?? ""));
  if (!phone) throw new AdminError("شماره موبایل مشتری درست نیست", 400);
  const description = text(input.description, 1000, "شرح قطعه", true);
  const machine = text(input.machine, 80, "مدل چرخ");
  const summary = text(input.summary, 1000, "خلاصه‌ی گفت‌وگو");
  const images = partRequestImages(input.images);
  const user = await User.findOne({ phone, role: "customer" }).select("_id name").lean();
  const name = text(input.name, 60, "نام") || user?.name || "";
  const now = new Date();
  const timeline = [{ at: now, by: who(actor), kind: "created" as TimelineKind, text: `ثبت توسط تیم از ${source === "whatsapp" ? "واتساپ" : source === "phone" ? "تماس تلفنی" : "مراجعه‌ی حضوری"}` }];
  if (summary) timeline.push({ at: now, by: who(actor), kind: source === "whatsapp" ? "whatsapp" : source === "phone" ? "call" : "note", text: summary });
  const doc = await PartRequest.create({
    no: await nextPartRequestNo(),
    userId: user?._id || null,
    name,
    phone,
    machine,
    description,
    images,
    source,
    assignee: { phone: actor.phone, name: actor.name || "" },
    timeline,
  });
  return toAdmin(doc.toObject());
}

const NOTE_KINDS: TimelineKind[] = ["note", "whatsapp", "call"];

/**
 * { action: "status", status, answer?, quotedPrice?, productId?, orderNo?, note? }
 * { action: "assign", phone } — "" برای برداشتن
 * { action: "note", kind: note|whatsapp|call, text }
 * سازگاری با نسخه‌ی قبل: { action: "answer", answer } = قیمت اعلام شد؛ { action: "close" }
 */
export async function partRequestAction(no: string, raw: unknown, actor: PartRequestActor): Promise<AdminPartRequest> {
  await ready();
  let input = asInput(raw);
  if (input.action === "answer") input = { action: "status", status: "quoted", answer: input.answer };
  if (input.action === "close") input = { action: "status", status: "closed" };
  const doc = await PartRequest.findOne({ no: String(no || "") });
  if (!doc) throw new AdminError("درخواست پیدا نشد", 404);
  const at = new Date();
  const by = who(actor);

  if (input.action === "assign") {
    const phone = String(input.phone ?? "") ? normalizePhone(String(input.phone)) || "" : "";
    if (String(input.phone ?? "") && !phone) throw new AdminError("شماره‌ی کارشناس درست نیست", 400);
    let name = "";
    if (phone) {
      const staff = (await partRequestStaff()).find((s) => s.phone === phone);
      if (!staff) throw new AdminError("این شماره عضو تیمِ درخواست قطعه نیست", 400);
      name = staff.name;
    }
    if ((doc.assignee?.phone || "") === phone) throw new AdminError("مسئول تغییری نکرده است", 400);
    doc.assignee = { phone, name };
    doc.timeline.push({ at, by, kind: "assign", text: phone ? `مسئول: ${name}` : "مسئول برداشته شد" });
  } else if (input.action === "note") {
    const kind = NOTE_KINDS.includes(input.kind as TimelineKind) ? (input.kind as TimelineKind) : "note";
    const body = text(input.text, 1000, kind === "whatsapp" ? "خلاصه‌ی گفت‌وگوی واتساپ" : kind === "call" ? "خلاصه‌ی تماس" : "یادداشت", true);
    doc.timeline.push({ at, by, kind, text: body });
  } else if (input.action === "status") {
    if (!isPartRequestStatus(input.status)) throw new AdminError("وضعیت نامعتبر است", 400);
    const status = input.status;
    /* «شناسایی» و «اعلام قیمت» را می‌شود با جزئیات تازه تکرار کرد (قیمت تازه، قطعه‌ی دیگر) */
    const repeatable = status === "identified" || status === "quoted";
    if (status === doc.status && !repeatable) throw new AdminError("وضعیت تغییری نکرده است", 400);
    const before = { productId: doc.productId, answer: doc.answer, quotedPrice: doc.quotedPrice };
    const note = text(input.note, 500, "یادداشت");
    const details: string[] = [];
    if (status === "identified" || status === "quoted") {
      const productId = String(input.productId ?? doc.productId ?? "").trim();
      if (productId && productId !== doc.productId) {
        const p = await Product.findOne({ id: productId }).select("id name").lean();
        if (!p) throw new AdminError("کالای انتخاب‌شده پیدا نشد", 400);
        doc.productId = p.id;
        details.push(p.name);
      }
    }
    if (status === "quoted") {
      const answer = text(input.answer, 1000, "پیام به مشتری", true);
      const rawPrice = toEnDigits(String(input.quotedPrice ?? "")).replace(/[,٬\s]/g, "");
      const price = rawPrice ? Number(rawPrice) : null;
      if (price !== null && (!Number.isFinite(price) || price < 0 || price > 10_000_000_000)) throw new AdminError("قیمت نامعتبر است", 400);
      doc.answer = answer;
      doc.quotedPrice = price === null ? null : Math.round(price);
      doc.answeredBy = by;
      doc.answeredAt = at;
      details.push(answer);
      if (price !== null) details.push(`${Math.round(price).toLocaleString("fa-IR")} تومان`);
    }
    if (status === "ordered") {
      const orderNo = toEnDigits(String(input.orderNo ?? "")).trim().toUpperCase();
      if (!orderNo) throw new AdminError("شماره‌ی سفارش را بنویسید", 400);
      if (!(await Order.exists({ orderNo }))) throw new AdminError(`سفارش ${orderNo} پیدا نشد`, 400);
      doc.orderNo = orderNo;
      details.push(`سفارش ${orderNo}`);
    }
    if (status === doc.status && !note && before.productId === doc.productId && before.answer === doc.answer && before.quotedPrice === doc.quotedPrice) {
      throw new AdminError("وضعیت تغییری نکرده است", 400);
    }
    doc.status = status;
    doc.timeline.push({ at, by, kind: "status", status, text: [details.join(" — "), note].filter(Boolean).join("\n") });
    /* اولین کسی که دست به درخواست می‌زند مسئولش می‌شود، مگر کسی از قبل باشد */
    if (!doc.assignee?.phone && status !== "closed") doc.assignee = { phone: actor.phone, name: actor.name || "" };
  } else {
    throw new AdminError("عملیات نامعتبر است", 400);
  }
  await doc.save();
  if (input.action === "status" && doc.status === "quoted") {
    const base = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
    void notify("partRequestAnswered", doc.phone, { no: doc.no, link: `${base}/account` });
  }
  return toAdmin(doc.toObject());
}
