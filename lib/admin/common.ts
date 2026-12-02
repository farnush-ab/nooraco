/* ابزار مشترک منطق پنل (lib/admin/*) */
import { randomBytes } from "node:crypto";
import type { Model } from "mongoose";
import { AdminError } from "@/lib/admin-error";
import { isMediaUrl, type MediaKind } from "@/lib/media";
import { dbConnect } from "@/lib/mongodb";
import { ensureSeeded } from "@/lib/seed";
import { normalizeFaText } from "@/lib/text";
import { toEnDigits } from "@/lib/phone";

export type Input = Record<string, unknown>;

export const fa = (n: number) => n.toLocaleString("fa-IR");

export function asInput(v: unknown): Input {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Input) : {};
}

export async function ready() {
  await dbConnect();
  await ensureSeeded();
}

/** متن یکدست‌شده با سقف طول؛ required → خالی خطاست */
export function text(v: unknown, max: number, label: string, required = false): string {
  const s = normalizeFaText(typeof v === "string" ? v : v == null ? "" : String(v));
  if (required && !s) throw new AdminError(`${label} لازم است`, 400);
  if (s.length > max) throw new AdminError(`${label} حداکثر ${fa(max)} نویسه است`, 400);
  return s;
}

/** مبلغ تومان: null/«» → null؛ ارقام فارسی و جداکننده‌ی هزارگان قبول؛ فقط عدد صحیح ≥ ۰ */
export function money(v: unknown, label: string): number | null {
  if (v === null || v === undefined || v === "") return null;
  let s = toEnDigits(String(v)).replace(/[٬,،\s]/g, "");
  /* «۲۵۰.۰۰۰» در ایران یعنی ۲۵۰ هزار، نه ۲۵۰ و اعشار؛ تومان اعشار ندارد */
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  else if (/[.٫]/.test(s)) throw new AdminError(`${label} نباید اعشار داشته باشد`, 400);
  const n = Number(s);
  if (!s || !Number.isFinite(n) || !Number.isInteger(n) || n < 0) throw new AdminError(`${label} نامعتبر است`, 400);
  return n;
}

/** URL عکسِ آپلودشده از همین نوع، یا «» */
export function mediaField(v: unknown, kind: MediaKind): string {
  if (v === undefined || v === null || v === "") return "";
  if (!isMediaUrl(v, kind)) throw new AdminError("عکس نامعتبر است؛ دوباره آپلود کنید", 400);
  return v;
}

/** id یکتا از روی پایه؛ در برخورد «-2»، «-3»… ؛ پایه‌ی خالی → prefix-hex */
export async function uniqueId(model: Model<{ id: string }>, base: string, prefix: string): Promise<string> {
  const root = base || `${prefix}-${randomBytes(3).toString("hex")}`;
  let id = root;
  for (let i = 2; await model.exists({ id }); i++) id = `${root}-${i}`;
  return id;
}

/** سند mongoose یا lean → شیء ساده بدون _id/__v/timestamps */
export function clean<T>(doc: unknown): T {
  const plain = ((doc as { toObject?: () => object }).toObject?.() ?? doc) as Record<string, unknown>;
  const { _id, __v, createdAt, updatedAt, ...rest } = plain;
  void _id; void __v; void createdAt; void updatedAt;
  return rest as T;
}

export async function nextSort(model: Model<{ sort: number }>, filter: object = {}): Promise<number> {
  const last = await model.findOne(filter).sort({ sort: -1 }).select("sort").lean();
  return (last?.sort ?? -1) + 1;
}
