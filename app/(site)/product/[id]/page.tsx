import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, ShieldCheck, Truck } from "lucide-react";
import SiteShell from "@/components/site/SiteShell";
import AddToCart from "@/components/site/AddToCart";
import Gallery from "@/components/site/Gallery";
import PriceTag from "@/components/site/PriceTag";
import ProductCard from "@/components/site/ProductCard";
import { getCatalogMeta, getStoreSettings } from "@/lib/catalog-server";
import { MACHINE_TYPE_LABEL } from "@/lib/catalog-types";
import { getShopProduct } from "@/lib/shop-server";
import { currentCustomer } from "@/lib/site-session";

export const dynamic = "force-dynamic";
const fa = (n: number) => n.toLocaleString("fa-IR");

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const r = await getShopProduct(params.id);
  if (!r) return { title: "محصول پیدا نشد | نوراکو" };
  return { title: `${r.product.name} — ${r.product.sku} | نوراکو`, description: r.product.desc.slice(0, 160) || `${r.product.name}، کد ${r.product.sku}` };
}

export default async function ProductPage({ params }: { params: { id: string } }) {
  const [r, me, settings, meta] = await Promise.all([getShopProduct(params.id), currentCustomer(), getStoreSettings(), getCatalogMeta()]);
  if (!r) notFound();
  const { product: p, brand, category, parentCategory, machines, related } = r;
  const icon = category?.icon || parentCategory?.icon || "gear";
  const shipping = settings.shipping.methods.filter((m) => m.enabled);
  const brandName = (id: string) => meta.brands.find((b) => b.id === id)?.name || "";
  /* برند چرخ جدا از برند قطعه است */
  const machineBrandName = (id: string) => meta.machineBrands.find((b) => b.id === id)?.name || "";

  return (
    <SiteShell>
      <div className="mx-auto max-w-[1180px] container-x">
        <nav aria-label="مسیر" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-ink-900/60">
          <a href="/shop" className="hover-line">
            فروشگاه
          </a>
          {parentCategory ? (
            <>
              <span aria-hidden>/</span>
              <a href={`/shop?category=${parentCategory.id}`} className="hover-line">
                {parentCategory.name}
              </a>
            </>
          ) : null}
          {category ? (
            <>
              <span aria-hidden>/</span>
              <a href={`/shop?category=${category.id}`} className="hover-line">
                {category.name}
              </a>
            </>
          ) : null}
        </nav>

        <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
          <Gallery images={p.images} name={p.name} icon={icon} />
          <div>
            {brand ? <span className="kicker">{brand.name}</span> : null}
            <h1 className="display mt-2 text-2xl leading-snug text-ink-900 sm:text-3xl">{p.name}</h1>
            <p className="mt-2 text-sm text-ink-900/60">
              کد قطعه: <span dir="ltr">{p.sku}</span>
            </p>
            <div className="mt-6">{p.available ? <PriceTag large price={p.price} oldPrice={p.oldPrice} wholesalePercent={me?.wholesalePercent || 0} /> : <p className="text-lg text-ink-900/50">فعلاً ناموجود</p>}</div>
            {p.variants.length && p.price === null ? <p className="mt-1 text-xs text-ink-900/60">قیمت با انتخاب اندازه مشخص می‌شود.</p> : null}
            <div className="mt-6">
              <AddToCart product={{ id: p.id, sku: p.sku, name: p.name, image: p.images[0] || "", unitLabel: p.unitLabel, price: p.price, available: p.available, variants: p.variants }} />
            </div>
            <ul className="mt-8 grid gap-3 text-sm text-ink-900/80">
              {p.genuine ? (
                <li className="flex items-center gap-2">
                  <BadgeCheck className="h-4 w-4 text-ink-800" aria-hidden /> اصل و اورجینال
                </li>
              ) : null}
              {p.warranty ? (
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-ink-800" aria-hidden /> {p.warranty}
                </li>
              ) : null}
              <li className="flex items-start gap-2">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-ink-800" aria-hidden />
                <div className="flex-1">
                  <ul className="grid gap-1">
                    {shipping.map((m) => (
                      <li key={m.id} className="flex justify-between gap-3">
                        <span>{m.label}</span>
                        <span className="shrink-0 text-ink-900/60">
                          {m.fee ? `${fa(m.fee)} تومان` : "رایگان"} · {m.eta}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {settings.shipping.freeShippingOver ? <p className="mt-1 text-xs text-ink-900/60">ارسال رایگان برای خرید بالای {fa(settings.shipping.freeShippingOver)} تومان</p> : null}
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          {p.desc ? (
            <section className="rounded-2xl border border-line bg-ink-50 p-6">
              <h2 className="text-base text-ink-900">توضیحات</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-8 text-ink-900/80">{p.desc}</p>
            </section>
          ) : null}
          {p.specs.length || p.machineTypes.length ? (
            <section className="rounded-2xl border border-line bg-ink-50 p-6">
              <h2 className="text-base text-ink-900">مشخصات</h2>
              <dl className="mt-3 divide-y divide-line text-sm">
                {p.machineTypes.length ? (
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-ink-900/60">نوع چرخ</dt>
                    <dd className="text-ink-900">{p.machineTypes.map((t) => MACHINE_TYPE_LABEL[t]).join("، ")}</dd>
                  </div>
                ) : null}
                {p.specs.map((s) => (
                  <div key={s.key} className="flex justify-between gap-4 py-2">
                    <dt className="text-ink-900/60">{s.key}</dt>
                    <dd className="text-ink-900">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
          {machines.length ? (
            <section className="rounded-2xl border border-line bg-ink-50 p-6 lg:col-span-2">
              <h2 className="text-base text-ink-900">سازگار با</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {machines.map((m) => (
                  <li key={m.id}>
                    <a href={`/shop?machine=${m.id}`} className="chip min-h-11 normal-case tracking-normal">
                      {machineBrandName(m.brand)} {m.model}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        {related.length ? (
          <section className="mt-14">
            <h2 className="display text-xl text-ink-900">کالاهای مشابه</h2>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {related.map((x) => (
                <ProductCard key={x.id} p={x} brandName={brandName(x.brand)} icon={icon} wholesalePercent={me?.wholesalePercent || 0} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </SiteShell>
  );
}
