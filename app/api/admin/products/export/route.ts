import { NextResponse } from "next/server";
import { adminErrorResponse, requireSection, requireStaff } from "@/lib/admin-auth";
import { exportProductsCsv } from "@/lib/admin/products-csv";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireStaff();
    requireSection(user, "products");
    const day = new Date().toISOString().slice(0, 10);
    return new NextResponse(await exportProductsCsv(), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="nooraco-products-${day}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
