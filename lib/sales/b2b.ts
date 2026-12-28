/* ابزار خرید عمده (سند ۳.۰، بخش ۶): سفارش سریع با کد، خرید دوباره، فهرست‌های ذخیره‌شده و سابقه‌ی کالاهای خریده‌شده.
   مبلغ واقعی همیشه از quoteCart/priceCart می‌آید؛ این‌جا فقط کالا پیدا و برای سبد آماده می‌شود. */
import { randomUUID } from "node:crypto";
import { Types, isValidObjectId } from "mongoose";
import { AdminError } from "@/lib/admin-error";
import { ready } from "@/lib/admin/common";
import { sellableStock, type Product as ProductT } from "@/lib/catalog-types";
import { toEnDigits } from "@/lib/phone";
import { toProduct } from "@/lib/product-shape";
import { normalizeFaText } from "@/lib/text";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { User } from "@/models/User";
import type { Customer } from "./http";

const MAX_QTY = 999;
const MAX_LINES = 200;
const MAX_LISTS = 20;

/** یک ردیف آماده برای سبد (هم‌شکل CartEntry سمت مرورگر، بی key) */
export interface CartReadyLine {
  productId: string;
  variantId: string;
  name: string;
  sku: string;
  image: string;
  unitLabel: string;
  /** فقط برای نمایش؛ مبلغ واقعی از quote */
  price: number | null;
  qty: number;
  /** null = همه‌چیز درست است؛ وگرنه چرا به سبد نمی‌رود */
  problem: null | "unavailable" | "needsVariant";
  /** موجودی قابل فروش وقتی شمرده می‌شود (برای هشدار) */
  sellable: number | null;
}

export interface LineInput {
  productId: string;
  variantId?: string;
  qty: number;
}

/** کد برای مقایسه: بی‌فاصله و خط تیره، حروف بزرگ، ارقام انگلیسی */
export const codeKey = (s: string) => toEnDigits(normalizeFaText(String(s || ""))).toUpperCase().replace(/[\s\-_./]/g, "");

function qtyOf(v: unknown): number {
  const n = Math.floor(Number(toEnDigits(String(v ?? "")).replace(/[,٬]/g, "")));
  return Number.isFinite(n) && n > 0 ? Math.min(MAX_QTY, n) : 1;
}

function readyLine(p: ProductT, variantId: string, qty: number): CartReadyLine {
  const v = variantId ? p.variants.find((x) => x.id === variantId) : undefined;
  const needsVariant = !v && p.variants.length > 0;
  const available = p.available && (!v || v.available) && sellableStock(p) !== 0;
  return {
    productId: p.id,
    variantId: v?.id || "",
    name: v ? `${p.name} — ${v.label}` : p.name,
    sku: v?.sku || p.sku,
    image: p.images[0] || "",
    unitLabel: p.unitLabel,
    price: v ? (v.price ?? p.price) : p.price,
    qty,
    problem: needsVariant ? "needsVariant" : available ? null : "unavailable",
    sellable: sellableStock(p),
  };
}

/** ردیف‌های شناخته‌شده (خرید دوباره، فهرست) → ردیف‌های آماده‌ی سبد؛ کالای حذف‌شده کنار می‌رود */
export async function hydrateLines(raw: unknown): Promise<{ lines: CartReadyLine[]; missing: number }> {
  await ready();
  const input = (Array.isArray(raw) ? raw : []).slice(0, MAX_LINES) as Partial<LineInput>[];
  const ids = [...new Set(input.map((l) => String(l?.productId || "")).filter(Boolean))];
  const products = new Map((await Product.find({ id: { $in: ids } }).lean()).map((d) => [d.id, toProduct(d)]));
  const lines: CartReadyLine[] = [];
  let missing = 0;
  for (const l of input) {
    const p = products.get(String(l?.productId || ""));
    if (!p) {
      missing++;
      continue;
    }
    lines.push(readyLine(p, String(l.variantId || ""), qtyOf(l.qty)));
  }
  return { lines, missing };
}

/**
 * سفارش سریع: هر خط «کد تعداد» (کد قطعه، پارت‌نامبر یا کد گونه؛ جداکننده فاصله، تب یا ویرگول — چسباندن از اکسل کار می‌کند).
 * کد تکراری جمع می‌شود. خروجی به همان ترتیب ورود است.
 */
export async function resolveQuickOrder(text: unknown): Promise<{ lines: (CartReadyLine & { code: string })[]; notFound: string[] }> {
  await ready();
  const rows = String(text ?? "")
    .split(/\r?\n/)
    .map((r) => toEnDigits(r).trim())
    .filter(Boolean)
    .slice(0, MAX_LINES);
  if (!rows.length) throw new AdminError("دست‌کم یک کد قطعه بنویسید", 400);
  const parsed: { code: string; key: string; qty: number }[] = [];
  for (const r of rows) {
    const m = r.match(/^(.+?)(?:[\s,،;\t×x*]+(\d[\d,٬]*))?$/i);
    const code = (m?.[1] || r).trim();
    const key = codeKey(code);
    if (!key) continue;
    const qty = m?.[2] ? qtyOf(m[2]) : 1;
    const same = parsed.find((x) => x.key === key);
    if (same) same.qty = Math.min(MAX_QTY, same.qty + qty);
    else parsed.push({ code, key, qty });
  }
  const keys = parsed.map((p) => p.key);
  /* مقایسه‌ی دقیق روی کلید نرمال‌شده؛ کاتالوگ چند هزار ردیفی است و فقط فیلدهای کد خوانده می‌شوند */
  const candidates = await Product.find({}).select("id sku partNumber variants.id variants.sku").lean();
  const hit = new Map<string, { productId: string; variantId: string }>();
  for (const c of candidates) {
    for (const v of c.variants || []) if (v.sku && keys.includes(codeKey(v.sku)) && !hit.has(codeKey(v.sku))) hit.set(codeKey(v.sku), { productId: c.id, variantId: v.id });
    for (const code of [c.sku, (c as { partNumber?: string }).partNumber || ""]) {
      const k = codeKey(code);
      if (k && keys.includes(k) && !hit.has(k)) hit.set(k, { productId: c.id, variantId: "" });
    }
  }
  const ids = [...new Set([...hit.values()].map((h) => h.productId))];
  const products = new Map((await Product.find({ id: { $in: ids } }).lean()).map((d) => [d.id, toProduct(d)]));
  const lines: (CartReadyLine & { code: string })[] = [];
  const notFound: string[] = [];
  for (const p of parsed) {
    const h = hit.get(p.key);
    const prod = h ? products.get(h.productId) : undefined;
    if (!h || !prod) notFound.push(p.code);
    else lines.push({ ...readyLine(prod, h.variantId, p.qty), code: p.code });
  }
  return { lines, notFound };
}

/* ───────── فهرست‌های ذخیره‌شده ───────── */

export interface SavedListT {
  id: string;
  name: string;
  lines: LineInput[];
  updatedAt: string;
}

function listLines(raw: unknown, allowEmpty = false): Required<LineInput>[] {
  const out: Required<LineInput>[] = [];
  for (const l of (Array.isArray(raw) ? raw : []).slice(0, MAX_LINES) as Partial<LineInput>[]) {
    const productId = String(l?.productId || "").trim().slice(0, 80);
    if (!productId) continue;
    const variantId = String(l?.variantId || "").trim().slice(0, 80);
    const same = out.find((x) => x.productId === productId && (x.variantId || "") === variantId);
    if (same) same.qty = Math.min(MAX_QTY, same.qty + qtyOf(l.qty));
    else out.push({ productId, variantId, qty: qtyOf(l.qty) });
  }
  if (!out.length && !allowEmpty) throw new AdminError("فهرست خالی است", 400);
  return out;
}

/* ---------- سبد رهاشده ---------- */

/** نسخه‌ای از سبد مرورگرِ مشتری واردشده در حسابش؛ مهمان چیزی ذخیره نمی‌کند. سبد خالی یعنی پاک کن. */
export async function syncCart(c: Pick<Customer, "id"> | null, body: unknown): Promise<{ saved: boolean }> {
  if (!c) return { saved: false };
  const lines = listLines((body as { lines?: unknown })?.lines, true);
  await ready();
  await User.updateOne({ _id: c.id }, { $set: { cart: { lines, updatedAt: lines.length ? new Date() : null } } });
  return { saved: true };
}

function listName(raw: unknown): string {
  const name = normalizeFaText(String(raw ?? "")).trim().slice(0, 60);
  if (!name) throw new AdminError("برای فهرست یک نام بنویسید", 400);
  return name;
}

const toListT = (l: { id: string; name: string; lines: LineInput[]; updatedAt: Date }): SavedListT => ({
  id: l.id,
  name: l.name,
  lines: (l.lines || []).map((x) => ({ productId: x.productId, variantId: x.variantId || "", qty: x.qty })),
  updatedAt: new Date(l.updatedAt).toISOString(),
});

export async function listSavedLists(c: Pick<Customer, "id">): Promise<SavedListT[]> {
  await ready();
  const u = await User.findById(c.id).select("savedLists").lean();
  return (u?.savedLists || []).map(toListT).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** فهرست تازه؛ نام تکراری همان فهرست را با ردیف‌های تازه جایگزین می‌کند */
export async function saveList(c: Pick<Customer, "id">, body: unknown): Promise<SavedListT> {
  await ready();
  const b = (body && typeof body === "object" ? body : {}) as { name?: unknown; lines?: unknown };
  const name = listName(b.name);
  const lines = listLines(b.lines);
  const u = await User.findById(c.id).select("savedLists");
  if (!u) throw new AdminError("ابتدا وارد حساب شوید", 401);
  const existing = u.savedLists.find((l) => l.name === name);
  const now = new Date();
  if (existing) {
    existing.lines = lines;
    existing.updatedAt = now;
  } else {
    if (u.savedLists.length >= MAX_LISTS) throw new AdminError(`حداکثر ${MAX_LISTS.toLocaleString("fa-IR")} فهرست؛ یکی را پاک کنید`, 400);
    u.savedLists.push({ id: randomUUID().slice(0, 8), name, lines, updatedAt: now });
  }
  await u.save();
  return toListT(u.savedLists.find((l) => l.name === name)!);
}

export async function deleteList(c: Pick<Customer, "id">, id: string): Promise<void> {
  await ready();
  /* شرط روی خود فهرست: timestamps همیشه updatedAt را عوض می‌کند و modifiedCount گواه نیست */
  const listId = String(id || "");
  const r = await User.updateOne({ _id: c.id, "savedLists.id": listId }, { $pull: { savedLists: { id: listId } } });
  if (!r.matchedCount) throw new AdminError("فهرست پیدا نشد", 404);
}

/* ───────── سابقه‌ی خرید ───────── */

export interface PurchasedItem {
  productId: string;
  variantId: string;
  name: string;
  sku: string;
  unitLabel: string;
  /** جمع تعداد در سفارش‌های پرداخت‌شده‌ی لغونشده */
  qty: number;
  orders: number;
  lastQty: number;
  lastUnitPrice: number;
  lastAt: string;
  lastOrderNo: string;
}

/** کالاهایی که مشتری خریده، تازه‌ترین اول — پایه‌ی «خرید دوباره» برای کارگاه‌ها */
export async function purchasedItems(userId: string, limit = 60): Promise<PurchasedItem[]> {
  await ready();
  if (!isValidObjectId(userId)) return [];
  const rows = await Order.aggregate<{
    _id: { p: string; v: string };
    name: string;
    sku: string;
    unitLabel: string;
    qty: number;
    orders: number;
    lastQty: number;
    lastUnitPrice: number;
    lastAt: Date;
    lastOrderNo: string;
  }>([
    { $match: { userId: new Types.ObjectId(userId), paymentStatus: "paid", status: { $ne: "cancelled" } } },
    { $sort: { createdAt: -1 } },
    { $unwind: "$items" },
    {
      $group: {
        _id: { p: "$items.productId", v: { $ifNull: ["$items.variantId", ""] } },
        name: { $first: "$items.name" },
        sku: { $first: "$items.sku" },
        unitLabel: { $first: "$items.unitLabel" },
        qty: { $sum: "$items.qty" },
        orders: { $sum: 1 },
        lastQty: { $first: "$items.qty" },
        lastUnitPrice: { $first: "$items.unitPrice" },
        lastAt: { $first: "$createdAt" },
        lastOrderNo: { $first: "$orderNo" },
      },
    },
    { $sort: { lastAt: -1 } },
    { $limit: Math.min(200, limit) },
  ]);
  return rows.map((r) => ({
    productId: r._id.p,
    variantId: r._id.v || "",
    name: r.name,
    sku: r.sku,
    unitLabel: r.unitLabel,
    qty: r.qty,
    orders: r.orders,
    lastQty: r.lastQty,
    lastUnitPrice: r.lastUnitPrice,
    lastAt: new Date(r.lastAt).toISOString(),
    lastOrderNo: r.lastOrderNo,
  }));
}
