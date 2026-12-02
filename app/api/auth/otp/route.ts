import { NextResponse } from "next/server";
import { issueOtp } from "@/lib/otp";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: { phone?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }
  const r = await issueOtp(String(body.phone || ""));
  if (r.ok) return NextResponse.json(r);
  return NextResponse.json({ error: r.error, ...(r.wait ? { wait: r.wait } : {}) }, { status: r.status });
}
