/* داده‌ی بخش‌های لندینگ از دیتابیس. ظاهر دست نمی‌خورد؛ اگر خواندن نشد هر بخش محتوای ثابت خودش را نشان می‌دهد. */
import { getCatalogMeta, getContent, getFeaturedProducts, getStoreSettings } from "@/lib/catalog-server";
import { POST_TAG_LABEL } from "@/lib/catalog-types";
import { Product } from "@/models/Product";

const faDate = (iso: string) => new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", year: "numeric", month: "long", day: "numeric" }).format(new Date(iso));

export interface LandingData {
  categories: { id: string; title: string; en: string; kind: string; count: number }[];
  categoryTotal: number;
  featured: { id: string; name: string; brand: string; price: number | null; oldPrice: number | null; tag: string; kind: string; image: string; available: boolean; hasVariants: boolean; sku: string; unitLabel: string }[];
  brands: { id: string; name: string; tagline: string; en: string; desc: string }[];
  tickerNames: string[];
  stats: { value: number; suffix: string; label: string; en: string }[];
  posts: { id: string; title: string; excerpt: string; date: string; cat: string; catLabel: string; read: string; cover: string }[];
  faqs: { q: string; a: string }[];
  contact: { phone: string; email: string; instagram: string; address: string };
}

export async function landingData(): Promise<LandingData | null> {
  try {
    const [meta, featured, content, settings, counts] = await Promise.all([
      getCatalogMeta(),
      getFeaturedProducts(),
      getContent(),
      getStoreSettings(),
      Product.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$category", n: { $sum: 1 } } }]),
    ]);
    const byCat = new Map(counts.map((c) => [c._id, c.n]));
    const roots = meta.categories.filter((c) => !c.parent);
    const iconOf = (catId: string) => {
      const c = meta.categories.find((x) => x.id === catId);
      return c?.icon || meta.categories.find((x) => x.id === c?.parent)?.icon || "gear";
    };
    return {
      categories: roots.map((r) => ({
        id: r.id,
        title: r.name,
        en: r.en,
        kind: r.icon,
        count: (byCat.get(r.id) || 0) + meta.categories.filter((c) => c.parent === r.id).reduce((s, c) => s + (byCat.get(c.id) || 0), 0),
      })),
      categoryTotal: meta.categories.length,
      featured: featured.slice(0, 8).map((p) => ({
        id: p.id,
        name: p.name,
        brand: meta.brands.find((b) => b.id === p.brand)?.name || "",
        price: p.price,
        oldPrice: p.oldPrice,
        tag: p.badge,
        kind: iconOf(p.category),
        image: p.images[0] || "",
        available: p.available,
        hasVariants: p.variants.length > 0,
        sku: p.sku,
        unitLabel: p.unitLabel,
      })),
      brands: meta.brands.filter((b) => b.inHouse).map((b) => ({ id: b.id, name: b.name, tagline: b.tagline, en: b.en, desc: b.desc })),
      tickerNames: meta.brands.map((b) => b.name),
      stats: settings.content.stats,
      posts: content.posts.slice(0, 3).map((p) => ({
        id: p.id,
        title: p.title,
        excerpt: p.excerpt,
        date: faDate(p.publishedAt),
        cat: p.tag,
        catLabel: POST_TAG_LABEL[p.tag],
        read: `${p.readMinutes.toLocaleString("fa-IR")} دقیقه`,
        cover: p.cover,
      })),
      faqs: content.faqs.map((f) => ({ q: f.q, a: f.a })),
      contact: { phone: settings.brand.phone, email: settings.brand.email, instagram: settings.brand.instagram, address: settings.brand.address },
    };
  } catch (err) {
    console.error("[landing] reading data failed; static content shown", err);
    return null;
  }
}
