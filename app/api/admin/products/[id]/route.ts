import { actorOf, adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { editProduct, getProduct, productLinks, removeProduct, type EditResult } from "@/lib/admin/products";
import { hideCost } from "@/lib/product-shape";
import { canSeeCost } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: { id: string } };

export async function GET(_req: Request, { params }: Ctx) {
  return adminRead("products", async (u) => {
    const product = await getProduct(params.id);
    const links = await productLinks([...product.alternatives, ...product.complements]);
    return { product: canSeeCost(u.role) ? product : hideCost(product), links };
  });
}

/** مشخصات (محصولات)، انبار (انبار) یا قیمت (قیمت)؛ قیمتِ غیرمدیر به صف تأیید می‌رود */
export async function PATCH(req: Request, { params }: Ctx) {
  return adminWrite(
    ["products", "products.price", "inventory"],
    async (u) => {
      const r = await editProduct(actorOf(u), params.id, await readJson(req));
      return { ...r, product: canSeeCost(u.role) ? r.product : hideCost(r.product) };
    },
    (r) => {
      const { product, pending } = r as EditResult;
      return pending ? `پیشنهاد تغییر قیمت «${product.name}» برای تأیید مدیر` : `ویرایش محصول «${product.name}»`;
    },
    params.id
  );
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return adminWrite(
    "products",
    async (u) => removeProduct(actorOf(u), params.id),
    (r) => ((r as { pending: unknown }).pending ? "درخواست حذف محصول برای تأیید مدیر" : "حذف محصول"),
    params.id
  );
}
