/* موجودی محصول: رزرو هنگام ثبت سفارش، کسر هنگام ارسال، آزادسازی هنگام لغو، و تاریخچه‌ی هر تغییر.
   محصولی که stock ندارد (null) کنترل نمی‌شود و این توابع از رویش رد می‌شوند. فقط سرور. */
import { AdminError } from "@/lib/admin-error";
import { Product } from "@/models/Product";
import { StockMove, type StockMoveType } from "@/models/StockMove";

export interface StockLine {
  productId: string;
  qty: number;
}

const fa = (n: number) => n.toLocaleString("fa-IR");

/** کم‌کردن امن رزرو (هرگز زیر صفر نمی‌رود) */
const releaseExpr = (qty: number) => ({
  $max: [0, { $subtract: [{ $ifNull: ["$reserved", 0] }, qty] }],
});

/** خطوط یکسان یک محصول جمع می‌شوند */
function merge(lines: StockLine[]): StockLine[] {
  const m = new Map<string, number>();
  for (const l of lines) if (l.qty > 0) m.set(l.productId, (m.get(l.productId) || 0) + l.qty);
  return [...m].map(([productId, qty]) => ({ productId, qty }));
}

/**
 * رزرو اتمی برای سفارش. اگر یکی جا نشد، رزروهای قبلی همین فراخوانی برمی‌گردند و خطای فارسی می‌آید.
 * خروجی: خطوطی که واقعاً رزرو شدند (فقط محصولات کنترل‌شده) — روی سفارش ذخیره می‌شود.
 */
export async function reserveStock(lines: StockLine[]): Promise<StockLine[]> {
  const done: StockLine[] = [];
  for (const l of merge(lines)) {
    const res = await Product.updateOne(
      {
        id: l.productId,
        stock: { $ne: null },
        $expr: {
          $gte: [{ $subtract: ["$stock", { $ifNull: ["$reserved", 0] }] }, l.qty],
        },
      },
      { $inc: { reserved: l.qty } }
    );
    if (res.modifiedCount === 1) {
      done.push(l);
      continue;
    }
    const p = await Product.findOne({ id: l.productId }).select("name stock reserved").lean();
    if (!p || p.stock === null || p.stock === undefined) continue; /* کنترل نمی‌شود */
    await releaseStock(done);
    const left = Math.max(0, p.stock - (p.reserved || 0));
    throw new AdminError(left > 0 ? `از «${p.name}» فقط ${fa(left)} عدد موجود است` : `«${p.name}» تمام شده است`, 400);
  }
  return done;
}

export async function releaseStock(lines: StockLine[]): Promise<void> {
  for (const l of merge(lines)) {
    await Product.updateOne({ id: l.productId, stock: { $ne: null } }, [{ $set: { reserved: releaseExpr(l.qty) } }], { updatePipeline: true });
  }
}

async function move(productId: string, type: StockMoveType, delta: number, by: string, note: string, ref: string, alsoRelease = 0) {
  const before = await Product.findOneAndUpdate(
    { id: productId, stock: { $ne: null } },
    [
      {
        $set: {
          stock: { $add: ["$stock", delta] },
          ...(alsoRelease ? { reserved: releaseExpr(alsoRelease) } : {}),
        },
      },
    ],
    { returnDocument: "before", updatePipeline: true }
  ).lean();
  if (!before || before.stock === null || before.stock === undefined) return;
  await StockMove.create({
    at: new Date(),
    productId,
    sku: before.sku,
    name: before.name,
    type,
    delta,
    before: before.stock,
    after: before.stock + delta,
    by,
    note,
    ref,
  });
}

/** ارسال سفارش: موجودی کم و رزرو آزاد می‌شود */
export async function deductStock(lines: StockLine[], by: string, ref: string): Promise<void> {
  for (const l of merge(lines)) await move(l.productId, "sale", -l.qty, by, "", ref, l.qty);
}

/** لغو سفارشِ ارسال‌شده: کالا به انبار برمی‌گردد */
export async function returnStock(lines: StockLine[], by: string, ref: string): Promise<void> {
  for (const l of merge(lines)) await move(l.productId, "return", l.qty, by, "", ref);
}

/** ورود، خروج یا اصلاح دستی از پنل */
export async function manualMove(productId: string, type: "in" | "out" | "adjust", delta: number, by: string, note: string): Promise<void> {
  await move(productId, type, delta, by, note, "");
}
