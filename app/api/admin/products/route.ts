import { actorOf, adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { hideCost } from "@/lib/product-shape";
import { canSeeCost } from "@/lib/roles";
import { createProduct, listProducts } from "@/lib/admin/products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return adminRead("products", async (u) => {
    const p = new URL(req.url).searchParams;
    const available = p.get("available");
    const page = await listProducts({
      q: p.get("q") || undefined,
      category: p.get("category") || undefined,
      brand: p.get("brand") || undefined,
      machine: p.get("machine") || undefined,
      available: available === "yes" || available === "no" ? available : undefined,
      featured: p.get("featured") === "1" || undefined,
      page: Number(p.get("page")) || 1,
      pageSize: Number(p.get("pageSize")) || 20,
      stock: (["low", "out", "in"] as const).find((s) => s === p.get("stock")),
      compat: p.get("compat") === "draft" ? "draft" : p.get("compat") === "verified" ? "verified" : undefined,
      country: p.get("country") || undefined,
    });
    return canSeeCost(u.role) ? page : { ...page, items: page.items.map(hideCost) };
  });
}

export async function POST(req: Request) {
  return adminWrite("products", async (u) => ({ product: await createProduct(await readJson(req), actorOf(u)) }), (r) => `افزودن محصول «${(r as { product: { name: string } }).product.name}»`);
}
