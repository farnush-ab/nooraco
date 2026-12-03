import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { getStoreSettings } from "@/lib/catalog-server";
import { footerLinks } from "@/lib/footer-links";

/** قاب صفحه‌های داخلی فروشگاه: سربرگ ثابت، محتوا با فاصله از بالا، فوتر با اطلاعات تماس واقعی */
export default async function SiteShell({ children }: { children: React.ReactNode }) {
  const [links, brand] = await Promise.all([footerLinks(), getStoreSettings().then((s) => s.brand).catch(() => null)]);
  return (
    <>
      <Navbar solid />
      <main className="min-h-[70svh] bg-ink-100 pb-20 pt-24 sm:pt-28">{children}</main>
      <Footer info={brand} links={links || undefined} />
    </>
  );
}
