import type { Metadata } from "next";
import { BadgeCheck, ChevronLeft, Search } from "lucide-react";
import SiteShell from "@/components/site/SiteShell";
import ProductCard from "@/components/site/ProductCard";
import { getCatalogMeta } from "@/lib/catalog-server";
import { MACHINE_TYPE_LABEL } from "@/lib/catalog-types";
import { getFinder } from "@/lib/finder";
import { currentCustomer } from "@/lib/site-session";
import { card, pageTitle, primary, secondary } from "@/components/site/styles";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "قطعه‌یاب — قطعه‌ی سازگار با چرخ شما | نوراکو",
  description: "برند و مدل چرخ خیاطی را انتخاب کنید و فقط قطعه‌هایی را ببینید که سازگاری‌شان را کارشناس فنی نوراکو تأیید کرده است.",
};

const fa = (n: number) => n.toLocaleString("fa-IR");
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";

function Step({ n, title, done, change, children, id }: { n: number; title: string; done?: string; change?: string; children?: React.ReactNode; id: string }) {
  return (
    <section id={id} className={`${card} scroll-mt-28 p-5 sm:p-6`} aria-labelledby={`${id}-h`}>
      <div className="flex items-center gap-3">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm ${done ? "bg-ink-900 text-ink-100" : "border border-ink-900/20 text-ink-900"}`} aria-hidden>
          {fa(n)}
        </span>
        <h2 id={`${id}-h`} className="text-base text-ink-900">
          {title}
          {done ? (
            <span className="ms-2 text-ink-900/60" dir="ltr">
              {done}
            </span>
          ) : null}
        </h2>
        {done && change ? (
          <a href={change} className="ms-auto inline-flex min-h-11 items-center px-2 text-xs text-ink-800 underline-offset-4 hover:underline">
            تغییر
          </a>
        ) : null}
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
    </section>
  );
}

const tile =
  "flex min-h-[64px] items-center justify-between gap-3 rounded-xl border border-ink-900/10 bg-white px-4 py-3 text-ink-900 transition-colors hover:border-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink-800";

export default async function FinderPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const me = await currentCustomer();
  const [f, meta] = await Promise.all([
    getFinder({ brand: one(searchParams.brand), model: one(searchParams.model), type: one(searchParams.type), q: one(searchParams.q) }, { wholesale: !!me?.wholesale }),
    getCatalogMeta(),
  ]);
  const brandName = (id: string) => meta.brands.find((b) => b.id === id)?.name || "";
  const iconOf = (catId: string) => {
    const c = meta.categories.find((x) => x.id === catId);
    return c?.icon || meta.categories.find((x) => x.id === c?.parent)?.icon || "gear";
  };
  const machineLabel = f.machine ? `${f.machine.brandName} ${f.machine.model}` : "";
  const requestHref = `/parts${f.machine ? `?machine=${encodeURIComponent(machineLabel)}` : ""}`;

  return (
    <SiteShell>
      <div className="mx-auto max-w-[980px] container-x">
        <div className="flex items-center gap-3 text-xs text-ink-900/60">
          <span>قطعه‌یاب</span>
          <span className="h-px w-8 bg-line" />
        </div>
        <h1 className={`${pageTitle} mt-3`}>قطعه‌ی چرخ‌تان را پیدا کنید</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-ink-900/70">
          برند و مدل چرخ را انتخاب کنید؛ فقط قطعه‌هایی را می‌بینید که سازگاری‌شان را کارشناس فنی نوراکو بررسی و تأیید کرده است.
        </p>

        <form action="/finder" method="get" className="mt-6" role="search">
          <div className="flex items-center gap-2 rounded-full border border-ink-900/15 bg-ink-50 px-4">
            <Search className="h-4 w-4 shrink-0 text-ink-900/50" aria-hidden />
            <label htmlFor="finder-q" className="sr-only">
              کد مدل چرخ
            </label>
            <input
              id="finder-q"
              name="q"
              type="search"
              dir="auto"
              defaultValue={f.q}
              placeholder="کد مدل را می‌دانید؟ مثلاً A5-AMH"
              className="h-12 min-w-0 flex-1 bg-transparent text-sm text-ink-900 outline-none placeholder:text-ink-900/40"
            />
            <button type="submit" className="h-9 shrink-0 rounded-full bg-ink-900 px-4 text-xs text-ink-100">
              جستجو
            </button>
          </div>
        </form>

        {f.q ? (
          <section className="mt-6" aria-label="نتیجه‌ی جستجوی مدل">
            {f.matches.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {f.matches.map((m) => (
                  <li key={m.id}>
                    <a href={`/finder?model=${m.id}#step-3`} className={tile}>
                      <span dir="ltr" className="text-sm">
                        {m.brandName} {m.model}
                      </span>
                      <span className="flex items-center gap-1 text-xs text-ink-900/60">
                        {m.parts ? `${fa(m.parts)} قطعه` : "به‌زودی"}
                        <ChevronLeft className="h-4 w-4" aria-hidden />
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-900/70">
                مدلی با «<span dir="ltr">{f.q}</span>» پیدا نشد.{" "}
                <a href={`/parts?machine=${encodeURIComponent(f.q)}`} className="text-ink-800 underline underline-offset-4">
                  درخواست قطعه بدهید
                </a>{" "}
                تا کارشناس ما پیدایش کند.
              </p>
            )}
          </section>
        ) : null}

        <div className="mt-8 grid gap-4">
          <Step n={1} id="step-1" title="برند چرخ" done={f.brand?.name} change="/finder">
            {f.brand ? null : f.brands.length ? (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {f.brands.map((b) => (
                  <li key={b.id}>
                    <a href={`/finder?brand=${b.id}#step-2`} className={tile}>
                      <span dir="ltr" className="text-sm">
                        {b.name}
                      </span>
                      <span className="text-[11px] text-ink-900/55">{fa(b.models)} مدل</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-900/70">هنوز مدل چرخی ثبت نشده است.</p>
            )}
          </Step>

          {f.brand ? (
            <Step n={2} id="step-2" title="مدل چرخ" done={f.machine?.model} change={`/finder?brand=${f.brand.id}#step-2`}>
              {f.machine ? null : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {f.models.map((m) => (
                    <li key={m.id}>
                      <a href={`/finder?model=${m.id}#step-3`} className={tile}>
                        <span>
                          <span dir="ltr" className="block text-sm">
                            {m.model}
                          </span>
                          <span className="text-[11px] text-ink-900/55">{MACHINE_TYPE_LABEL[m.type]}</span>
                        </span>
                        <span className="flex items-center gap-1 text-xs text-ink-900/60">
                          {m.parts ? `${fa(m.parts)} قطعه` : "به‌زودی"}
                          <ChevronLeft className="h-4 w-4" aria-hidden />
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Step>
          ) : null}

          {f.machine ? (
            <Step
              n={3}
              id="step-3"
              title="نوع قطعه"
              done={f.type === "all" ? "همه" : f.type?.name}
              change={f.types.length > 1 ? `/finder?model=${f.machine.id}#step-3` : undefined}
            >
              {!f.types.length ? (
                <div className="text-sm leading-7 text-ink-900/70">
                  <p>
                    هنوز قطعه‌ی تأییدشده‌ای برای <span dir="ltr">{machineLabel}</span> ثبت نشده است. کد یا عکس قطعه را بفرستید تا کارشناس ما پیدایش کند.
                  </p>
                  <a href={requestHref} className={`${primary} mt-4`}>
                    درخواست قطعه
                  </a>
                </div>
              ) : f.type ? null : (
                <ul className="flex flex-wrap gap-2">
                  {f.types.map((t) => (
                    <li key={t.category.id}>
                      <a href={`/finder?model=${f.machine!.id}&type=${t.category.id}#results`} className="chip min-h-11 normal-case tracking-normal">
                        {t.category.name} <span className="text-ink-900/50">({fa(t.count)})</span>
                      </a>
                    </li>
                  ))}
                  <li>
                    <a href={`/finder?model=${f.machine.id}&type=all#results`} className="chip min-h-11 normal-case tracking-normal">
                      همه‌ی قطعات
                    </a>
                  </li>
                </ul>
              )}
            </Step>
          ) : null}
        </div>

        {f.machine && f.type ? (
          <section id="results" className="mt-10 scroll-mt-28" aria-labelledby="results-h">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="results-h" className="display text-xl text-ink-900">
                {fa(f.products.length)} قطعه برای <span dir="ltr">{machineLabel}</span>
              </h2>
              <p className="flex items-center gap-1 text-xs text-ink-900/60">
                <BadgeCheck className="h-4 w-4 text-ink-800" aria-hidden /> سازگاری تأییدشده‌ی کارشناس فنی
              </p>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {f.products.map((p) => (
                <ProductCard key={p.id} p={p} brandName={brandName(p.brand)} icon={iconOf(p.category)} wholesalePercent={me?.wholesalePercent || 0} />
              ))}
            </div>
            <div className={`${card} mt-8 flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between`}>
              <p className="text-sm text-ink-900/75">قطعه‌ی مورد نظر را ندیدید؟</p>
              <a href={requestHref} className={secondary}>
                درخواست قطعه با عکس یا کد
              </a>
            </div>
          </section>
        ) : null}
      </div>
    </SiteShell>
  );
}
