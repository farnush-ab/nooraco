import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, FileText, PackageCheck, ShieldCheck, Truck } from "lucide-react";
import SiteShell from "@/components/site/SiteShell";
import AddToCart from "@/components/site/AddToCart";
import Gallery from "@/components/site/Gallery";
import PriceTag from "@/components/site/PriceTag";
import ProductCard from "@/components/site/ProductCard";
import { getCatalogMeta, getStoreSettings } from "@/lib/catalog-server";
import { MACHINE_TYPE_LABEL, PRODUCT_DOC_LABEL, sellableStock, stockState } from "@/lib/catalog-types";
import { getShopProduct } from "@/lib/shop-server";
import { currentCustomer } from "@/lib/site-session";
import { hasOwnWholesale } from "@/lib/sales/unit-price";
import { videoEmbed } from "@/lib/video";

export const dynamic = "force-dynamic";
const fa = (n: number) => n.toLocaleString("fa-IR");

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const r = await getShopProduct(params.id);
  if (!r) return { title: "محصول پیدا نشد | نوراکو" };
  const p = r.product;
  /* عنوان و توضیح سئو از پنل؛ خالی باشد از نام و توضیحات ساخته می‌شود */
  const title = p.seoTitle || `${p.name} — ${p.sku}`;
  const description = p.seoDescription || p.desc.slice(0, 160) || `${p.name}، کد ${p.sku}${p.partNumber ? `، پارت‌نامبر ${p.partNumber}` : ""}`;
  return {
    title: `${title} | نوراکو`,
    description,
    alternates: { canonical: `/product/${p.id}` },
    openGraph: { title, description, type: "website", images: p.images[0] ? [{ url: p.images[0] }] : undefined },
  };
}

export default async function ProductPage({ params }: { params: { id: string } }) {
  const [r, me, settings, meta] = await Promise.all([getShopProduct(params.id), currentCustomer(), getStoreSettings(), getCatalogMeta()]);
  if (!r) notFound();
  const { product: p, brand, category, parentCategory, machines, related, alternatives, complements, wholesaleOffered } = r;
  const wholesale = !!me?.wholesale;
  /* قیمت عمده‌ی مخصوص کالا جای درصد عمده‌ی مشتری را می‌گیرد (همان قاعده‌ی priceCart) */
  const percent = hasOwnWholesale(p) ? 0 : me?.wholesalePercent || 0;
  const video = videoEmbed(p.videoUrl);
  const stock = stockState(p);
  const left = sellableStock(p);
  const facts: { k: string; v: string; ltr?: boolean }[] = [
    { k: "کد قطعه", v: p.sku, ltr: true },
    ...(p.partNumber ? [{ k: "پارت‌نامبر", v: p.partNumber, ltr: true }] : []),
    ...(brand ? [{ k: "برند قطعه", v: brand.name }] : []),
    ...(p.country ? [{ k: "کشور سازنده", v: p.country }] : []),
    ...(p.machineTypes.length ? [{ k: "نوع چرخ", v: p.machineTypes.map((t) => MACHINE_TYPE_LABEL[t]).join("، ") }] : []),
    ...p.specs.map((x) => ({ k: x.key, v: x.value })),
  ];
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
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-900/60">
              <span>
                کد قطعه: <span dir="ltr">{p.sku}</span>
              </span>
              {p.partNumber ? (
                <span>
                  پارت‌نامبر: <span dir="ltr">{p.partNumber}</span>
                </span>
              ) : null}
            </p>
            <div className="mt-6">{stock !== "out" ? <PriceTag large price={p.price} oldPrice={p.oldPrice} wholesalePercent={percent} /> : <p className="text-lg text-ink-900/50">فعلاً ناموجود</p>}</div>
            {p.variants.length && p.price === null ? <p className="mt-1 text-xs text-ink-900/60">قیمت با انتخاب اندازه مشخص می‌شود.</p> : null}
            {stock === "in" || stock === "low" ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-ink-900/75">
                <PackageCheck className="h-4 w-4 text-ink-800" aria-hidden /> موجود در انبار{stock === "low" && left !== null ? ` — فقط ${fa(left)} عدد` : ""}
              </p>
            ) : null}
            {wholesale && (p.wholesalePrice !== null || p.tiers.length) && p.price !== null ? (
              <div className="mt-5 rounded-xl border border-line bg-white p-4">
                <p className="text-sm text-ink-900">قیمت همکار</p>
                <table className="mt-2 w-full text-sm">
                  <caption className="sr-only">قیمت بر اساس تعداد</caption>
                  <thead>
                    <tr className="text-xs text-ink-900/55">
                      <th scope="col" className="py-1 text-start font-normal">تعداد</th>
                      <th scope="col" className="py-1 text-end font-normal">هر عدد</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {[
                      ...(p.wholesalePrice !== null ? [{ minQty: Math.max(1, p.wholesaleMinQty || 1), price: p.wholesalePrice }] : []),
                      ...p.tiers,
                    ]
                      .sort((a, b) => a.minQty - b.minQty)
                      .map((t) => (
                        <tr key={t.minQty}>
                          <td className="py-1.5">از {fa(t.minQty)} عدد</td>
                          <td className="py-1.5 text-end">{fa(t.price)} تومان</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : !wholesale && wholesaleOffered ? (
              <p className="mt-4 text-xs leading-6 text-ink-900/60">
                خرید عمده یا همکاری؟{" "}
                <a href={me ? "/account#wholesale" : `/login?callbackUrl=${encodeURIComponent(`/product/${p.id}`)}`} className="text-ink-800 underline underline-offset-4">
                  قیمت همکار را با حساب عمده ببینید
                </a>
              </p>
            ) : null}
            <div className="mt-6">
              <AddToCart
                wholesale={wholesale}
                product={{
                  id: p.id,
                  sku: p.sku,
                  name: p.name,
                  image: p.images[0] || "",
                  unitLabel: p.unitLabel,
                  price: p.price,
                  available: stock !== "out",
                  variants: p.variants,
                  wholesalePrice: p.wholesalePrice,
                  wholesaleMinQty: p.wholesaleMinQty,
                  tiers: p.tiers,
                  sellable: left,
                }}
              />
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
          <section className="rounded-2xl border border-line bg-ink-50 p-6">
            <h2 className="text-base text-ink-900">مشخصات</h2>
            <dl className="mt-3 divide-y divide-line text-sm">
              {facts.map((f) => (
                <div key={f.k} className="flex justify-between gap-4 py-2">
                  <dt className="shrink-0 text-ink-900/60">{f.k}</dt>
                  <dd className="text-end text-ink-900" dir={f.ltr ? "ltr" : undefined}>
                    {f.v}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          {p.usage ? (
            <section className="rounded-2xl border border-line bg-ink-50 p-6">
              <h2 className="text-base text-ink-900">کاربرد</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-8 text-ink-900/80">{p.usage}</p>
            </section>
          ) : null}
          {machines.length ? (
            <section className="rounded-2xl border border-line bg-ink-50 p-6">
              <h2 className="flex items-center gap-2 text-base text-ink-900">
                سازگار با <BadgeCheck className="h-4 w-4 text-ink-800" aria-label="تأییدشده‌ی کارشناس فنی" />
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {machines.map((m) => (
                  <li key={m.id}>
                    <a href={`/finder?model=${m.id}`} className="chip min-h-11 normal-case tracking-normal" dir="ltr">
                      {machineBrandName(m.brand)} {m.model}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-ink-900/55">سازگاری را کارشناس فنی نوراکو بررسی و تأیید کرده است.</p>
            </section>
          ) : null}
          {video ? (
            <section className="rounded-2xl border border-line bg-ink-50 p-6 lg:col-span-2">
              <h2 className="text-base text-ink-900">ویدیو</h2>
              <div className="mt-3 aspect-video overflow-hidden rounded-xl bg-ink-900">
                {video.kind === "iframe" ? (
                  <iframe src={video.src} title={`ویدیوی ${p.name}`} className="h-full w-full" loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen />
                ) : (
                  <video src={video.src} controls preload="metadata" className="h-full w-full" />
                )}
              </div>
            </section>
          ) : null}
          {p.docs.length ? (
            <section className="rounded-2xl border border-line bg-ink-50 p-6 lg:col-span-2">
              <h2 className="text-base text-ink-900">فایل‌ها و کاتالوگ</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {p.docs.map((d) => (
                  <li key={d.url}>
                    <a href={d.url} target="_blank" rel="noopener" className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-white px-4 py-2 text-sm text-ink-900 hover:border-ink-800">
                      <FileText className="h-5 w-5 shrink-0 text-ink-800" aria-hidden />
                      <span className="flex-1">{d.label || PRODUCT_DOC_LABEL[d.kind]}</span>
                      <span className="text-[11px] text-ink-900/50">PDF</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        {alternatives.length ? (
          <section className="mt-14">
            <h2 className="display text-xl text-ink-900">قطعه‌های جایگزین</h2>
            <p className="mt-1 text-sm text-ink-900/60">به‌جای این قطعه هم کار می‌کنند؛ تأییدشده‌ی کارشناس فنی.</p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {alternatives.map((x) => (
                <ProductCard key={x.id} p={x} brandName={brandName(x.brand)} icon={icon} wholesalePercent={me?.wholesalePercent || 0} />
              ))}
            </div>
          </section>
        ) : null}

        {complements.length ? (
          <section className="mt-14">
            <h2 className="display text-xl text-ink-900">معمولاً همراهش می‌خرند</h2>
            <p className="mt-1 text-sm text-ink-900/60">قطعه‌های مکملی که کارشناس فنی پیشنهاد کرده است.</p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {complements.map((x) => (
                <ProductCard key={x.id} p={x} brandName={brandName(x.brand)} icon={icon} wholesalePercent={me?.wholesalePercent || 0} />
              ))}
            </div>
          </section>
        ) : null}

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
