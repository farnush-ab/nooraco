import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { addBlockedPhone, recentOtpLog, removeBlockedPhone, saveOtpLimits, setBlockedPhones } from "@/lib/admin/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return adminRead("security", async () => ({ log: await recentOtpLog(80) }));
}

/** بدنه: { otp? , addBlocked? , removeBlocked? , blockedPhones? (جایگزینی کل فهرست) } */
export async function PATCH(req: Request) {
  return adminWrite("security", async () => {
    const body = ((await readJson(req)) || {}) as { otp?: unknown; blockedPhones?: unknown; addBlocked?: unknown; removeBlocked?: unknown };
    let blockedPhones: string[] | undefined;
    if (body.addBlocked !== undefined) blockedPhones = await addBlockedPhone(body.addBlocked);
    if (body.removeBlocked !== undefined) blockedPhones = await removeBlockedPhone(body.removeBlocked);
    if (body.blockedPhones !== undefined) blockedPhones = await setBlockedPhones(body.blockedPhones);
    return {
      ...(body.otp !== undefined ? { otp: await saveOtpLimits(body.otp) } : {}),
      ...(blockedPhones ? { blockedPhones } : {}),
    };
  }, "ویرایش تنظیمات ورود و OTP");
}
