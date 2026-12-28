import { adminRead, adminWrite, readJson } from "@/lib/admin/http";
import { getWalletSettings, saveWalletSettings } from "@/lib/admin/payments";
import { adminAdjustWallet, walletOverview, walletReconcile } from "@/lib/sales/wallet-server";
import { normalizePhone } from "@/lib/phone";
import { parseToman } from "@/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** نمای کلی + تنظیمات؛ ?reconcile=<موبایل> تطبیق دفتر و موجودی یک مشتری */
export async function GET(req: Request) {
  const reconcile = new URL(req.url).searchParams.get("reconcile");
  return adminRead("wallet", async () => {
    if (reconcile !== null) return { reconcile: await walletReconcile(normalizePhone(reconcile) || "") };
    return { overview: await walletOverview(), settings: await getWalletSettings() };
  });
}

/** افزایش/کسر دستی: { phone, amount, direction, note, sms } */
export async function POST(req: Request) {
  return adminWrite("wallet", async (u) => {
    const b = (await readJson(req)) as { phone?: unknown; amount?: unknown; direction?: unknown; note?: unknown; sms?: unknown };
    const r = await adminAdjustWallet({
      phone: String(b?.phone ?? ""),
      amount: (() => {
        const p = parseToman(b?.amount);
        return p.ok ? p.value ?? 0 : Number.NaN;
      })(),
      direction: b?.direction === "debit" ? "debit" : "credit",
      note: String(b?.note ?? ""),
      by: u.phone,
      sms: b?.sms === true,
    });
    return { balance: r.balance };
  }, "تغییر دستی موجودی کیف پول");
}

/** تنظیمات کیف پول */
export async function PATCH(req: Request) {
  return adminWrite("wallet", async () => ({ settings: await saveWalletSettings(await readJson(req)) }), "ویرایش تنظیمات کیف پول");
}
