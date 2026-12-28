import type { Metadata } from "next";
import SiteShell from "@/components/site/SiteShell";
import PartRequestForm from "@/components/site/PartRequestForm";
import { pageTitle } from "@/components/site/styles";
import { currentCustomer } from "@/lib/site-session";
import { getStoreSettings } from "@/lib/catalog-server";
import { whatsappLink } from "@/lib/part-request-types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "درخواست قطعه | نوراکو", description: "قطعه‌ای که در فروشگاه نیست را بخواهید؛ کارشناسان نوراکو پیدا می‌کنند و پیامک می‌دهند." };

export default async function PartsPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const [me, settings] = await Promise.all([currentCustomer(), getStoreSettings()]);
  const whatsapp = settings.brand.whatsapp ? whatsappLink(settings.brand.whatsapp) : "";
  const machine = typeof searchParams.machine === "string" ? searchParams.machine : "";
  return (
    <SiteShell>
      <div className="mx-auto max-w-[720px] container-x">
        <h1 className={pageTitle}>درخواست قطعه</h1>
        <p className="mt-3 text-sm leading-7 text-ink-900/70">قطعه‌ای را که در فروشگاه پیدا نکردید بنویسید؛ با عکس و مدل چرخ سریع‌تر پیدا می‌شود. پاسخ را پیامک می‌کنیم.</p>
        {me ? (
          <PartRequestForm initialMachine={machine} whatsapp={whatsapp} />
        ) : (
          <div className="mt-8 rounded-2xl border border-line bg-ink-50 p-8 text-center">
            <p className="text-sm text-ink-900">برای ثبت درخواست وارد حساب شوید (فقط با شماره موبایل).</p>
            <a href={`/login?callbackUrl=${encodeURIComponent(machine ? `/parts?machine=${encodeURIComponent(machine)}` : "/parts")}`} className="mt-6 inline-flex h-12 items-center rounded-full bg-ink-900 px-6 text-sm text-ink-100">
              ورود
            </a>
            {whatsapp ? (
              <p className="mt-5 text-xs text-ink-900/60">
                یا بی‌ثبت‌نام{" "}
                <a href={`${whatsapp}?text=${encodeURIComponent(`سلام، قطعه می‌خواهم.${machine ? `\nمدل چرخ: ${machine}` : ""}`)}`} target="_blank" rel="noreferrer" className="hover-line text-ink-900">
                  در واتساپ بفرستید
                </a>{" "}
                (با عکس قطعه).
              </p>
            ) : null}
          </div>
        )}
      </div>
    </SiteShell>
  );
}
