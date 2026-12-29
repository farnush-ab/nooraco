import { NextResponse } from "next/server";
import { adminErrorResponse, requireSection, requireStaff } from "@/lib/admin-auth";
import { exportProductsCsv, exportProductsXlsx } from "@/lib/admin/products-csv";
import { canSeeCost } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** خروجی همه‌ی محصولات؛ پیش‌فرض اکسل، ‎?format=csv‎ برای CSV. بها فقط برای نقش‌هایی که آن را می‌بینند. */
export async function GET(req: Request) {
  try {
    const user = await requireStaff();
    requireSection(user, "products");
    const viewer = { seeCost: canSeeCost(user.role) };
    const day = new Date().toISOString().slice(0, 10);
    const csv = new URL(req.url).searchParams.get("format") === "csv";
    const body = csv ? await exportProductsCsv(viewer) : new Uint8Array(await exportProductsXlsx(viewer));
    return new NextResponse(body, {
      headers: {
        "Content-Type": csv ? "text/csv; charset=utf-8" : XLSX,
        "Content-Disposition": `attachment; filename="nooraco-products-${day}.${csv ? "csv" : "xlsx"}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
