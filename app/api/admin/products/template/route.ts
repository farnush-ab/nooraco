import { NextResponse } from "next/server";
import { adminErrorResponse, requireSection, requireStaff } from "@/lib/admin-auth";
import { productsCsvTemplate } from "@/lib/admin/products-csv";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireStaff();
    requireSection(user, "products");
    return new NextResponse(productsCsvTemplate(), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="nooraco-products-template.csv"',
      },
    });
  } catch (err) {
    return adminErrorResponse(err);
  }
}
