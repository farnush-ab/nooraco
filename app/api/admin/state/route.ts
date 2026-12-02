import { NextResponse } from "next/server";
import { adminErrorResponse, requireStaff } from "@/lib/admin-auth";
import { buildAdminState } from "@/lib/admin-state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireStaff();
    return NextResponse.json(await buildAdminState(user));
  } catch (err) {
    return adminErrorResponse(err);
  }
}
