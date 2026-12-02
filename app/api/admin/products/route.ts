import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { createProduct, listProducts } from "@/lib/admin/products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return adminRead("products", async () => {
    const p = new URL(req.url).searchParams;
    const available = p.get("available");
    return listProducts({
      q: p.get("q") || undefined,
      category: p.get("category") || undefined,
      brand: p.get("brand") || undefined,
      machine: p.get("machine") || undefined,
      available: available === "yes" || available === "no" ? available : undefined,
      featured: p.get("featured") === "1" || undefined,
      page: Number(p.get("page")) || 1,
      pageSize: Number(p.get("pageSize")) || 20,
    });
  });
}

export async function POST(req: Request) {
  return adminWrite("products", async () => ({ product: await createProduct(await readJson(req)) }));
}
