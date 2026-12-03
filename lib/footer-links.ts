import { getCatalogMeta } from "@/lib/catalog-server";

/** دسته‌های اصلی و برندهای واقعی برای فوتر؛ خطا → null (فوتر فهرست ثابت خودش را نشان می‌دهد) */
export async function footerLinks() {
  try {
    const meta = await getCatalogMeta();
    return {
      categories: meta.categories.filter((c) => !c.parent).map((c) => ({ label: c.name, href: `/shop?category=${c.id}` })),
      brands: meta.brands.map((b) => ({ label: b.name, href: `/shop?brand=${b.id}` })),
    };
  } catch {
    return null;
  }
}
