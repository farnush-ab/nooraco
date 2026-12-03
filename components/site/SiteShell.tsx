import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

/** قاب صفحه‌های داخلی فروشگاه: سربرگ ثابت، محتوا با فاصله از بالا، فوتر */
export default function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar solid />
      <main className="min-h-[70svh] bg-ink-100 pb-20 pt-24 sm:pt-28">{children}</main>
      <Footer />
    </>
  );
}
