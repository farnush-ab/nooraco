/* انبار (سند ۳.۰، بخش ۸): هشدار کم/تمام، موجودی قابل فروش و رزرو، کالای در راه، جای قفسه،
   ورود/خروج/اصلاح دستی با تاریخچه، و گزارش کالای راکد. فقط محصولات «شمارشی» (stock ≠ null). فقط سرور. */
import { AdminError } from "@/lib/admin-error";
import { sellableStock, stockState, type Product as ProductT, type StockState } from "@/lib/catalog-types";
import { toEnDigits } from "@/lib/phone";
import { manualMove } from "@/lib/stock";
import { escapeRegex, normalizeFaText } from "@/lib/text";
import { Product } from "@/models/Product";
import { StockMove, STOCK_MOVE_TYPES, type StockMoveType } from "@/models/StockMove";
import { toProduct } from "@/lib/product-shape";
import { asInput, fa, ready, text } from "./common";
import { stockFilter } from "./products";

const DAY = 86_400_000;

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  image: string;
  stock: number;
  reserved: number;
  sellable: number;
  minStock: number;
  incoming: number;
  incomingEta: string | null;
  location: ProductT["location"];
  state: StockState;
  /** آخرین ارسال سفارش (فقط گزارش راکد) */
  lastSaleAt?: string | null;
}

export type InventoryView = "alerts" | "all" | "incoming" | "stale";
export const INVENTORY_VIEWS: InventoryView[] = ["alerts", "all", "incoming", "stale"];
export const STALE_DAYS = [30, 60, 90, 180] as const;

export interface InventoryQuery {
  view?: string;
  q?: string;
  days?: number;
  page?: number;
}

export interface InventoryPage {
  items: InventoryItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: { low: number; out: number; incoming: number; tracked: number };
}

const PAGE = 30;

function toItem(p: ProductT, lastSaleAt?: Date | null): InventoryItem {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    image: p.images[0] || "",
    stock: p.stock ?? 0,
    reserved: p.reserved || 0,
    sellable: sellableStock(p) ?? 0,
    minStock: p.minStock || 0,
    incoming: p.incoming || 0,
    incomingEta: p.incomingEta,
    location: p.location,
    state: stockState(p),
    ...(lastSaleAt !== undefined ? { lastSaleAt: lastSaleAt ? lastSaleAt.toISOString() : null } : {}),
  };
}

const TRACKED = { stock: { $ne: null } };

export async function inventoryCounts(): Promise<InventoryPage["counts"]> {
  await ready();
  const [low, out, incoming, tracked] = await Promise.all([
    Product.countDocuments({ ...TRACKED, ...stockFilter("low") }),
    Product.countDocuments({ ...TRACKED, ...stockFilter("out") }),
    Product.countDocuments({ ...TRACKED, incoming: { $gt: 0 } }),
    Product.countDocuments(TRACKED),
  ]);
  return { low, out, incoming, tracked };
}

export async function listInventory(query: InventoryQuery): Promise<InventoryPage> {
  await ready();
  const view = (INVENTORY_VIEWS as string[]).includes(String(query.view)) ? (query.view as InventoryView) : "alerts";
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const filter: Record<string, unknown> = { ...TRACKED };
  const and: Record<string, unknown>[] = [];
  const q = toEnDigits(normalizeFaText(query.q || "")).slice(0, 60);
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    and.push({ $or: [{ name: re }, { sku: re }, { partNumber: re }, { "location.shelf": re }] });
  }
  if (view === "alerts") and.push({ $or: [stockFilter("low"), stockFilter("out")] });
  if (view === "incoming") filter.incoming = { $gt: 0 };
  if (and.length) filter.$and = and;

  const counts = await inventoryCounts();
  if (view === "stale") return { ...(await staleItems(filter, query.days, page)), counts };

  /* هشدارها: تمام‌شده‌ها اول، بعد کمترین موجودی قابل فروش */
  const sort: Record<string, 1 | -1> = view === "incoming" ? { incomingEta: 1, _id: 1 } : { _sellable: 1, name: 1 };
  const [docs, total] = await Promise.all([
    Product.aggregate([
      { $match: filter },
      { $addFields: { _sellable: { $subtract: ["$stock", { $ifNull: ["$reserved", 0] }] } } },
      { $sort: sort },
      { $skip: (page - 1) * PAGE },
      { $limit: PAGE },
      { $project: { _sellable: 0 } },
    ]),
    Product.countDocuments(filter),
  ]);
  return { items: docs.map((d) => toItem(toProduct(d))), total, page, pageSize: PAGE, counts };
}

/** کالای راکد: موجودی دارد ولی N روز است ارسالی نداشته (کالای تازه‌تر از N روز حساب نمی‌شود) */
async function staleItems(filter: Record<string, unknown>, daysRaw: unknown, page: number, now = new Date()) {
  const days = (STALE_DAYS as readonly number[]).includes(Number(daysRaw)) ? Number(daysRaw) : 60;
  const since = new Date(now.getTime() - days * DAY);
  const sold = await StockMove.aggregate<{ _id: string; last: Date }>([{ $match: { type: "sale" } }, { $group: { _id: "$productId", last: { $max: "$at" } } }]);
  const lastSale = new Map(sold.map((s) => [s._id, s.last]));
  const recent = sold.filter((s) => s.last >= since).map((s) => s._id);
  const match = { ...filter, stock: { $gt: 0 }, id: { $nin: recent }, createdAt: { $lt: since } };
  const [docs, total] = await Promise.all([
    Product.find(match)
      .sort({ stock: -1, _id: 1 })
      .skip((page - 1) * PAGE)
      .limit(PAGE)
      .lean(),
    Product.countDocuments(match),
  ]);
  return { items: docs.map((d) => toItem(toProduct(d), lastSale.get(d.id) || null)), total, page, pageSize: PAGE };
}

export interface StockActionInput {
  type: "in" | "out" | "adjust";
  /** in/out: تعداد؛ adjust: شمارش تازه */
  qty: number;
  note: string;
}

/** ورود، خروج یا اصلاح شمارش از پنل؛ خروج بیش از موجودیِ آزاد (رزرو سفارش‌ها) رد می‌شود */
export async function stockAction(actor: { phone: string; name?: string }, productId: string, body: unknown): Promise<InventoryItem> {
  await ready();
  const b = asInput(body);
  const type = b.type;
  if (type !== "in" && type !== "out" && type !== "adjust") throw new AdminError("نوع عملیات انبار نامعتبر است", 400);
  const qtyRaw = Number(toEnDigits(String(b.qty ?? "").replace(/[٬,\s]/g, "")));
  if (!Number.isInteger(qtyRaw) || qtyRaw < 0 || qtyRaw > 1_000_000) throw new AdminError("تعداد باید عدد صحیح باشد", 400);
  if (type !== "adjust" && qtyRaw === 0) throw new AdminError("تعداد باید دست‌کم ۱ باشد", 400);
  const note = text(b.note, 200, "توضیح");
  if (type !== "in" && !note) throw new AdminError(type === "out" ? "دلیل خروج را بنویسید (مثلاً «آسیب‌دیده» یا «نمونه»)" : "دلیل اصلاح شمارش را بنویسید", 400);

  const doc = await Product.findOne({ id: String(productId || "") }).lean();
  if (!doc) throw new AdminError("محصول پیدا نشد", 404);
  const p = toProduct(doc);
  if (p.stock === null) throw new AdminError("موجودی این محصول شمرده نمی‌شود؛ اول در فرم محصول «شمارش موجودی» را روشن کنید", 400);
  const delta = type === "in" ? qtyRaw : type === "out" ? -qtyRaw : qtyRaw - p.stock;
  if (type === "adjust" && delta === 0) throw new AdminError("شمارش تازه با موجودی فعلی یکی است", 400);
  if (p.stock + delta < (p.reserved || 0)) {
    throw new AdminError(
      `${fa(p.reserved)} عدد برای سفارش‌ها رزرو است؛ موجودی نمی‌تواند کمتر از آن شود${type === "out" ? ` (حداکثر خروج: ${fa(Math.max(0, p.stock - p.reserved))})` : ""}`,
      400
    );
  }
  /* «ورود کالا» از کالای در راه کم می‌کند */
  await manualMove(p.id, type, delta, actor.name || actor.phone, note);
  if (type === "in" && p.incoming > 0) {
    const left = Math.max(0, p.incoming - qtyRaw);
    await Product.updateOne({ id: p.id }, { $set: { incoming: left, ...(left === 0 ? { incomingEta: null } : {}) } });
  }
  return toItem(toProduct(await Product.findOne({ id: p.id }).lean()));
}

export interface StockMoveRow {
  id: string;
  at: string;
  productId: string;
  sku: string;
  name: string;
  type: StockMoveType;
  delta: number;
  before: number;
  after: number;
  by: string;
  note: string;
  ref: string;
}

export async function listMoves(query: { productId?: string; type?: string; page?: number; pageSize?: number }): Promise<{ items: StockMoveRow[]; total: number; page: number; pageSize: number }> {
  await ready();
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(query.pageSize) || 30)));
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const filter: Record<string, unknown> = {};
  if (query.productId) filter.productId = String(query.productId);
  if ((STOCK_MOVE_TYPES as readonly string[]).includes(String(query.type))) filter.type = query.type;
  const [docs, total] = await Promise.all([
    StockMove.find(filter)
      .sort({ at: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    StockMove.countDocuments(filter),
  ]);
  return {
    items: docs.map((d) => ({
      id: String(d._id),
      at: d.at.toISOString(),
      productId: d.productId,
      sku: d.sku,
      name: d.name,
      type: d.type,
      delta: d.delta,
      before: d.before,
      after: d.after,
      by: d.by,
      note: d.note,
      ref: d.ref,
    })),
    total,
    page,
    pageSize,
  };
}

export interface LabelItem {
  id: string;
  sku: string;
  name: string;
  location: ProductT["location"];
  price: number | null;
}

/** داده‌ی برچسب بارکد/QR برای چاپ */
export async function labelItems(ids: string[]): Promise<LabelItem[]> {
  await ready();
  const clean = [...new Set(ids.map(String).filter(Boolean))].slice(0, 120);
  const docs = await Product.find({ id: { $in: clean } }).lean();
  const byId = new Map(docs.map((d) => [d.id, toProduct(d)]));
  return clean
    .map((id) => byId.get(id))
    .filter((p): p is ProductT => !!p)
    .map((p) => ({ id: p.id, sku: p.sku, name: p.name, location: p.location, price: p.price }));
}
