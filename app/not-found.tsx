import SiteShell from "@/components/site/SiteShell";

export default function NotFound() {
  return (
    <SiteShell>
      <div className="mx-auto max-w-[640px] container-x py-16 text-center">
        <p className="serif text-6xl text-ink-900/30">۴۰۴</p>
        <h1 className="display mt-4 text-2xl text-ink-900">این صفحه پیدا نشد</h1>
        <p className="mt-3 text-sm leading-7 text-ink-900/70">شاید کالا حذف شده یا آدرس اشتباه است. از فروشگاه دنبالش بگردید.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href="/shop" className="inline-flex h-12 items-center rounded-full bg-ink-900 px-6 text-sm text-ink-100">
            فروشگاه
          </a>
          <a href="/parts" className="inline-flex h-12 items-center rounded-full border border-ink-900/20 px-6 text-sm text-ink-900">
            درخواست قطعه
          </a>
        </div>
      </div>
    </SiteShell>
  );
}
