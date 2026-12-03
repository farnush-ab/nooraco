/* درخواست حساب عمده، درخواست قطعه و آپلود عکس مشتری */
import type { Types } from "mongoose";
import { AdminError } from "@/lib/admin-error";
import { globalSingleton } from "@/lib/global-store";
import { isMediaKind, isMediaUrl } from "@/lib/media";
import { saveMedia } from "@/lib/media-server";
import { dbConnect } from "@/lib/mongodb";
import { normalizePhone, toEnDigits } from "@/lib/phone";
import { notify } from "@/lib/sms";
import { normalizeFaText } from "@/lib/text";
import { Counter } from "@/models/Counter";
import { PartRequest, type PartRequestDoc, type PartRequestStatus } from "@/models/PartRequest";
import { User } from "@/models/User";
import type { Customer } from "./http";

const bad = (m: string, status = 400) => new AdminError(m, status);
const fa = (n: number) => n.toLocaleString("fa-IR");
type Input = Record<string, unknown>;
const asInput = (v: unknown): Input => (v && typeof v === "object" && !Array.isArray(v) ? (v as Input) : {});

function text(v: unknown, max: number, label: string, required = false): string {
  const s = normalizeFaText(typeof v === "string" ? v : "");
  if (required && !s) throw bad(`${label} را وارد کنید`);
  if (s.length > max) throw bad(`${label} حداکثر ${fa(max)} نویسه است`);
  return s;
}

export interface Actor {
  phone: string;
  name?: string;
}

/* ---------- حساب عمده ---------- */

export async function requestWholesale(c: Customer, raw: unknown): Promise<void> {
  const input = asInput(raw);
  const shopName = text(input.shopName, 60, "نام کارگاه یا فروشگاه", true);
  const city = text(input.city, 40, "شهر", true);
  const note = text(input.note, 300, "توضیح");
  await dbConnect();
  if (c.customerType === "wholesale") throw bad("حساب شما همین حالا عمده است");
  const res = await User.updateOne(
    { _id: c.id, customerType: { $ne: "wholesale" }, "wholesaleRequest.status": { $ne: "pending" } },
    { $set: { wholesaleRequest: { status: "pending", shopName, city, note, requestedAt: new Date() } } }
  );
  if (!res.matchedCount) throw bad("درخواست قبلی‌تان هنوز در حال بررسی است", 409);
}

/** تأیید یا رد درخواست عمده (برای پنل ۳ب). مستقیم هم می‌شود مشتری را عمده کرد یا درصدش را عوض کرد. */
export async function decideWholesale(rawPhone: string, raw: unknown, actor: Actor): Promise<void> {
  const input = asInput(raw);
  const phone = normalizePhone(String(rawPhone || ""));
  await dbConnect();
  const user = phone ? await User.findOne({ phone }) : null;
  if (!user) throw bad("مشتری پیدا نشد", 404);
  if (input.approve === true) {
    const percent = Number(toEnDigits(String(input.percent ?? "")).trim());
    if (!Number.isInteger(percent) || percent < 1 || percent > 50) throw bad("درصد تخفیف عمده باید عددی از ۱ تا ۵۰ باشد");
    await User.updateOne(
      { _id: user._id },
      { $set: { customerType: "wholesale", wholesalePercent: percent, "wholesaleRequest.status": "approved" } }
    );
    void notify("wholesaleApproved", user.phone, { name: user.name || "", percent: fa(percent) });
  } else {
    await User.updateOne({ _id: user._id }, { $set: { "wholesaleRequest.status": "rejected", "wholesaleRequest.note": text(input.reason, 300, "دلیل") || user.wholesaleRequest?.note || "" } });
    void notify("wholesaleRejected", user.phone, { name: user.name || "" });
  }
  void actor;
}

/* ---------- درخواست قطعه ---------- */

export const MAX_OPEN_PART_REQUESTS = 3;
export const MAX_PART_REQUESTS_PER_DAY = 10;

export interface PublicPartRequest {
  no: string;
  name: string;
  phone: string;
  machine: string;
  description: string;
  images: string[];
  status: PartRequestStatus;
  answer: string;
  answeredBy: string;
  answeredAt: string | null;
  createdAt: string;
}

function toPublic(d: PartRequestDoc & { _id: Types.ObjectId }): PublicPartRequest {
  return {
    no: d.no,
    name: d.name || "",
    phone: d.phone,
    machine: d.machine || "",
    description: d.description,
    images: [...(d.images || [])],
    status: d.status,
    answer: d.answer || "",
    answeredBy: d.answeredBy || "",
    answeredAt: d.answeredAt ? new Date(d.answeredAt).toISOString() : null,
    createdAt: (d.createdAt || new Date()).toISOString(),
  };
}

export async function createPartRequest(c: Customer, raw: unknown): Promise<PublicPartRequest> {
  const input = asInput(raw);
  const description = text(input.description, 1000, "شرح قطعه", true);
  const machine = text(input.machine, 80, "مدل چرخ");
  const images = Array.isArray(input.images) ? input.images : [];
  if (images.length > 3) throw bad("حداکثر ۳ عکس");
  if (!images.every((u) => isMediaUrl(u, "requests"))) throw bad("عکس نامعتبر است؛ دوباره بارگذاری کنید");
  await dbConnect();
  const open = await PartRequest.countDocuments({ userId: c.id, status: "new" });
  if (open >= MAX_OPEN_PART_REQUESTS) throw bad("درخواست‌های قبلی‌تان هنوز در حال بررسی‌اند؛ بعد از پاسخ، درخواست تازه بدهید");
  const today = await PartRequest.countDocuments({ userId: c.id, createdAt: { $gte: new Date(Date.now() - 86_400_000) } });
  if (today >= MAX_PART_REQUESTS_PER_DAY) throw bad("امروز درخواست زیادی ثبت کرده‌اید؛ فردا دوباره تلاش کنید", 429);
  const counter = await Counter.findOneAndUpdate({ key: "part-request" }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" });
  const doc = await PartRequest.create({
    no: `R${100000 + counter.seq}`,
    userId: c.id,
    name: c.name || "",
    phone: c.phone,
    machine,
    description,
    images: images as string[],
  });
  return toPublic(doc);
}

export async function listPartRequestsForUser(c: Customer): Promise<PublicPartRequest[]> {
  await dbConnect();
  const docs = await PartRequest.find({ userId: c.id }).sort({ createdAt: -1 }).limit(50);
  return docs.map(toPublic);
}

/** پاسخ به درخواست قطعه (برای پنل ۳ب)؛ پیامک به مشتری */
export async function answerPartRequest(no: string, rawAnswer: unknown, actor: Actor): Promise<PublicPartRequest> {
  const answer = text(rawAnswer, 1000, "پاسخ", true);
  await dbConnect();
  const doc = await PartRequest.findOneAndUpdate(
    { no: String(no || "") },
    { $set: { status: "answered", answer, answeredBy: actor.name || actor.phone, answeredAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!doc) throw bad("درخواست پیدا نشد", 404);
  const base = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
  void notify("partRequestAnswered", doc.phone, { no: doc.no, link: `${base}/account/requests` });
  return toPublic(doc);
}

export async function closePartRequest(no: string, actor: Actor): Promise<PublicPartRequest> {
  await dbConnect();
  const doc = await PartRequest.findOneAndUpdate(
    { no: String(no || "") },
    { $set: { status: "closed", answeredBy: actor.name || actor.phone } },
    { returnDocument: "after" }
  );
  if (!doc) throw bad("درخواست پیدا نشد", 404);
  return toPublic(doc);
}

/* ---------- آپلود عکس مشتری ---------- */

export const CUSTOMER_UPLOADS_PER_HOUR = 20;
const uploadLog = globalSingleton("customerUploads", () => new Map<string, number[]>());

/** مشتری فقط عکس «درخواست قطعه» می‌فرستد؛ همان بررسی بایت‌ها و ۲ مگابایتِ پنل */
export async function uploadCustomerMedia(c: Customer, kind: unknown, file: unknown): Promise<string> {
  if (!isMediaKind(kind) || kind !== "requests") throw bad("اجازه‌ی بارگذاری این نوع عکس را ندارید", 403);
  if (!(file instanceof File)) throw bad("فایلی انتخاب نشده است");
  const now = Date.now();
  const recent = (uploadLog.get(c.id) || []).filter((t) => now - t < 3_600_000);
  if (recent.length >= CUSTOMER_UPLOADS_PER_HOUR) throw bad("تعداد عکس‌های این ساعت زیاد است؛ کمی بعد تلاش کنید", 429);
  recent.push(now);
  uploadLog.set(c.id, recent);
  if (uploadLog.size > 10_000) uploadLog.clear();
  return saveMedia("requests", file);
}
