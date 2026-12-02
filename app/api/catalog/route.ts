import { NextResponse } from "next/server";
import { getCatalogMeta, getContent, getFeaturedProducts, getStoreSettings } from "@/lib/catalog-server";

export const runtime = "nodejs";
/* بدون این، Next این مسیر را در زمان بیلد اجرا و نتیجه را ثابت می‌کند؛ یعنی هر
   تغییری که ادمین در پنل می‌دهد تا بیلد بعدی روی سایت دیده نمی‌شود. */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [meta, featured, settings, content] = await Promise.all([getCatalogMeta(), getFeaturedProducts(), getStoreSettings(), getContent()]);
    return NextResponse.json({
      categories: meta.categories,
      brands: meta.brands,
      machines: meta.machines,
      featured,
      brand: settings.brand,
      features: settings.features,
      content,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "خواندن کاتالوگ انجام نشد" }, { status: 500 });
  }
}
