import { NextResponse } from "next/server";
import { adminErrorResponse, requireSection, requireStaff } from "@/lib/admin-auth";
import { productsCsvTemplate, productsXlsxTemplate } from "@/lib/admin/products-csv";
import { canSeeCost } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireStaff();
    requireSection(user, "products");
    const csv = new URL(req.url).searchParams.get("format") === "csv";
    const body = csv ? productsCsvTemplate() : new Uint8Array(await productsXlsxTemplate({ seeCost: canSeeCost(user.role) }));
    return new NextResponse(body, {
      headers: {
        "Content-Type": csv ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="nooraco-products-template.${csv ? "csv" : "xlsx"}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
