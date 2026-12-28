import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import SiteShell from "@/components/site/SiteShell";
import ProductCard from "@/components/site/ProductCard";
import { pageTitle, select } from "@/components/site/styles";
import { getCatalogMeta } from "@/lib/catalog-server";
import { MACHINE_TYPES, MACHINE_TYPE_LABEL } from "@/lib/catalog-types";
import { SHOP_SORTS, listShopProducts } from "@/lib/shop-server";
import { currentCustomer } from "@/lib/site-session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "فروشگاه قطعات | نوراکو", description: "قطعات و لوازم چرخ خیاطی صنعتی: سوزن، پایه، قیچی، قطعات یدکی — جستجو با کد قطعه یا مدل چرخ." };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";
const fa = (n: number) => n.toLocaleString("fa-IR");

export default async function ShopPage({ searchParams }: { searchParams: SP }) {
  const q = one(searchParams.q).slice(0, 60);
  const f = {
    category: one(searchParams.category),
    brand: one(searchParams.brand),
    machine: one(searchParams.machine),
    type: one(searchParams.type),
    available: one(searchParams.available) === "1",
    sort: one(searchParams.sort) || "new",
  };
  const page = Math.max(1, Number(one(searchParams.page)) || 1);
  const [meta, data, me] = await Promise.all([getCatalogMeta(), listShopProducts({ q, ...f, page }), currentCustomer()]);
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const brandName = (id: string) => meta.brands.find((b) => b.id === id)?.name || "";
  /* برند چرخ جدا از برند قطعه است */
  const machineBrandName = (id: string) => meta.machineBrands.find((b) => b.id === id)?.name || "";
  const iconOf = (catId: string) => {
    const c = meta.categories.find((x) => x.id === catId);
    const parent = c?.parent ? meta.categories.find((x) => x.id === c.parent) : null;
    return c?.icon || parent?.icon || "gear";
  };
  const hrefFor = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    for (const [k, v] of Object.entries(f)) if (v && v !== "new") sp.set(k, v === true ? "1" : String(v));
    if (p > 1) sp.set("page", String(p));
    const s = sp.toString();
    return s ? `/shop?${s}` : "/shop";
  };
  const activeFilters = [f.category, f.brand, f.machine, f.type, f.available ? "1" : ""].filter(Boolean).length;
  const roots = meta.categories.filter((c) => !c.parent);

  const filters = (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
      <label className="block">
        <span className="text-xs text-ink-900/60">دسته</span>
        <select name="category" defaultValue={f.category} className={`${select} mt-1`}>
          <option value="">همه‌ی دسته‌ها</option>
          {roots.map((r) => [
            <option key={r.id} value={r.id}>
              {r.name}
            </option>,
            ...meta.categories
              .filter((c) => c.parent === r.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  — {c.name}
                </option>
              )),
          ])}
        </select>
      </label>
      <label className="block">
        <span className="text-xs text-ink-900/60">برند</span>
        <select name="brand" defaultValue={f.brand} className={`${select} mt-1`}>
          <option value="">همه‌ی برندها</option>
          {meta.brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-xs text-ink-900/60">نوع چرخ</span>
        <select name="type" defaultValue={f.type} className={`${select} mt-1`}>
          <option value="">همه</option>
          {MACHINE_TYPES.map((t) => (
            <option key={t} value={t}>
              {MACHINE_TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </label>
      {meta.machines.length ? (
        <label className="block">
          <span className="text-xs text-ink-900/60">مدل چرخ</span>
          <select name="machine" defaultValue={f.machine} className={`${select} mt-1`}>
            <option value="">همه‌ی مدل‌ها</option>
            {meta.machines.map((m) => (
              <option key={m.id} value={m.id}>
                {machineBrandName(m.brand)} {m.model}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="flex min-h-11 items-center gap-3 text-sm text-ink-900">
        <input type="checkbox" name="available" value="1" defaultChecked={f.available} className="h-5 w-5 accent-ink-900" />
        فقط کالاهای موجود
      </label>
      <button type="submit" className="inline-flex h-11 items-center justify-center rounded-full bg-ink-900 px-5 text-sm text-ink-100 hover:bg-ink-800">
        اعمال فیلتر
      </button>
      {activeFilters ? (
        <a href={q ? `/shop?q=${encodeURIComponent(q)}` : "/shop"} className="text-center text-xs text-ink-900/60 underline-offset-4 hover:underline">
          پاک کردن فیلترها
        </a>
      ) : null}
    </div>
  );

  return (
    <SiteShell>
      <div className="mx-auto max-w-[1180px] container-x">
        <div className="flex items-center gap-3 text-xs text-ink-900/60">
          <span>فروشگاه</span>
          <span className="h-px w-8 bg-line" />
        </div>
        <h1 className={`${pageTitle} mt-3`}>فروشگاه قطعات</h1>

        <form action="/shop" method="get" className="mt-6">
          <div className="flex items-center gap-2 rounded-full border border-ink-900/15 bg-ink-50 px-4">
            <Search className="h-4 w-4 shrink-0 text-ink-900/50" aria-hidden />
            <label htmlFor="shop-q" className="sr-only">
              جستجو
            </label>
            <input
              id="shop-q"
              name="q"
              type="search"
              defaultValue={q}
              autoFocus={one(searchParams.focus) === "search"}
              placeholder="نام، کد قطعه یا مدل چرخ (مثلاً DBx1 یا DDL-8700)"
              className="h-12 min-w-0 flex-1 bg-transparent text-sm text-ink-900 outline-none placeholder:text-ink-900/40"
            />
            <button type="submit" className="h-10 shrink-0 rounded-full bg-ink-900 px-4 text-xs text-ink-100">
              جستجو
            </button>
          </div>

          <div className="mt-6 grid gap-8 lg:grid-cols-[260px_1fr]">
            <aside>
              <details className="rounded-2xl border border-line bg-ink-50 p-4 lg:hidden" open={false}>
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm text-ink-900">
                  <SlidersHorizontal className="h-4 w-4" aria-hidden /> فیلترها{activeFilters ? ` (${fa(activeFilters)})` : ""}
                </summary>
                <div className="mt-4">{filters}</div>
              </details>
              <div className="hidden lg:block">{filters}</div>
            </aside>

            <section aria-label="نتیجه‌ها">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-900/70" aria-live="polite">
                  {fa(data.total)} کالا{q ? ` برای «${q}»` : ""}
                </p>
                <label className="flex items-center gap-2 text-xs text-ink-900/60">
                  مرتب‌سازی
                  <select name="sort" defaultValue={f.sort} className="h-11 rounded-full border border-ink-900/15 bg-ink-50 px-3 text-xs text-ink-900">
                    {Object.entries(SHOP_SORTS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="h-11 rounded-full border border-ink-900/20 px-3 text-xs text-ink-900">
                    مرتب کن
                  </button>
                </label>
              </div>
              {data.items.length ? (
                <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
                  {data.items.map((p) => (
                    <ProductCard key={p.id} p={p} brandName={brandName(p.brand)} icon={iconOf(p.category)} wholesalePercent={me?.wholesalePercent || 0} />
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-line bg-ink-50 p-8 text-center">
                  <p className="text-sm text-ink-900">کالایی پیدا نشد.</p>
                  <p className="mt-2 text-xs leading-6 text-ink-900/60">
                    قطعه‌ای که می‌خواهید را پیدا نمی‌کنید؟{" "}
                    <a href="/parts" className="hover-line text-ink-900">
                      درخواست قطعه بدهید
                    </a>{" "}
                    تا برایتان پیدا کنیم.
                  </p>
                </div>
              )}
              {pages > 1 ? (
                <nav className="mt-8 flex items-center justify-center gap-3 text-sm" aria-label="صفحه‌بندی">
                  {page > 1 ? (
                    <a href={hrefFor(page - 1)} className="inline-flex h-11 items-center gap-1 rounded-full border border-ink-900/20 px-4">
                      <ChevronRight className="h-4 w-4" aria-hidden /> قبلی
                    </a>
                  ) : null}
                  <span className="text-ink-900/60">
                    صفحه‌ی {fa(page)} از {fa(pages)}
                  </span>
                  {page < pages ? (
                    <a href={hrefFor(page + 1)} className="inline-flex h-11 items-center gap-1 rounded-full border border-ink-900/20 px-4">
                      بعدی <ChevronLeft className="h-4 w-4" aria-hidden />
                    </a>
                  ) : null}
                </nav>
              ) : null}
            </section>
          </div>
        </form>
      </div>
    </SiteShell>
  );
}
