import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Ticker from "@/components/Ticker";
import Manifesto from "@/components/Manifesto";
import Bento from "@/components/Bento";
import Chapters from "@/components/Chapters";
import Products from "@/components/Products";
import Brands from "@/components/Brands";
import Stats from "@/components/Stats";
import Journal from "@/components/Journal";
import Faq from "@/components/Faq";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import ScrollProgress from "@/components/ui/ScrollProgress";
import { landingData } from "@/lib/landing-data";
import { footerLinks } from "@/lib/footer-links";

/* داده‌ی بخش‌ها هر بار از دیتابیس (تغییرات پنل فوراً دیده شود) */
export const dynamic = "force-dynamic";

export default async function Home() {
  const [d, links] = await Promise.all([landingData(), footerLinks()]);
  return (
    <main className="relative">
      <ScrollProgress />
      <Navbar />
      <Hero />
      <Ticker names={d?.tickerNames} />
      <Manifesto />
      <Bento categories={d?.categories} total={d?.categoryTotal} />
      <Chapters />
      <Products items={d?.featured} />
      <Brands items={d?.brands} />
      <Stats items={d?.stats} />
      <Journal items={d?.posts} />
      <Faq items={d?.faqs} />
      <Contact info={d?.contact} />
      <Footer info={d?.contact} links={links || undefined} />
      {/* global film grain */}
      <div aria-hidden className="grain-overlay" />
    </main>
  );
}
