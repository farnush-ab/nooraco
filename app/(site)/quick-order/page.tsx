import type { Metadata } from "next";
import SiteShell from "@/components/site/SiteShell";
import QuickOrder from "@/components/site/QuickOrder";
import { pageTitle } from "@/components/site/styles";

export const metadata: Metadata = {
  title: "سفارش سریع با کد قطعه | نوراکو",
  description: "فهرست کد قطعه‌ها و تعدادشان را بنویسید یا از اکسل بچسبانید؛ همه یک‌جا به سبد می‌روند.",
};

export default function QuickOrderPage() {
  return (
    <SiteShell>
      <div className="mx-auto max-w-[860px] container-x">
        <h1 className={pageTitle}>سفارش سریع با کد قطعه</h1>
        <p className="mb-6 mt-2 text-sm leading-7 text-ink-900/70">برای کارگاه‌ها و همکارانی که کد قطعه‌ها را می‌دانند: فهرست را یک‌جا بنویسید و به سبد بفرستید.</p>
        <QuickOrder />
      </div>
    </SiteShell>
  );
}
