"use client";
import Logo from "./Logo";
import { Instagram, MessageCircle, Send } from "lucide-react";
import { contactView, type ContactInfo } from "@/lib/contact";

type Link = { label: string; href: string };
const cols: { title: string; items: Link[] }[] = [
  {
    title: "مجموعه",
    items: [
      { label: "قیچی", href: "/shop?category=scissors" },
      { label: "سوزن", href: "/shop?category=needles" },
      { label: "فولدر و پایه", href: "/shop?category=folders-feet" },
      { label: "ماشین‌آلات دوخت و برش", href: "/shop?category=machines" },
      { label: "قطعات یدکی خیاطی", href: "/shop?category=spare-parts" },
    ],
  },
  {
    title: "برندها",
    items: [
      { label: "PIN", href: "/shop?brand=pin" },
      { label: "STRONG H", href: "/shop?brand=strong-h" },
      { label: "همه‌ی برندها", href: "/#brands" },
    ],
  },
  {
    title: "نوراکو",
    items: [
      { label: "فروشگاه", href: "/shop" },
      { label: "قطعه‌یاب", href: "/finder" },
      { label: "سفارش سریع با کد", href: "/quick-order" },
      { label: "مجله", href: "/journal" },
      { label: "درخواست قطعه", href: "/parts" },
      { label: "حساب من", href: "/account" },
      { label: "تماس", href: "/#contact" },
    ],
  },
];

/** links: دسته‌ها و برندهای واقعی (از سرور)؛ بدون آن همان فهرست ثابت */
export default function Footer({ info, links }: { info?: ContactInfo | null; links?: { categories: Link[]; brands: Link[] } } = {}) {
  const c = contactView(info);
  const columns = links
    ? [
        { title: "مجموعه", items: links.categories.slice(0, 6) },
        { title: "برندها", items: links.brands.slice(0, 6) },
        cols[2],
      ]
    : cols;
  return (
    <footer className="relative overflow-hidden bg-ink-950 pt-20 pb-8 text-ink-100">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            "radial-gradient(rgba(174,188,197,0.30) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
          maskImage:
            "radial-gradient(ellipse at top, black 20%, transparent 65%)",
        }}
      />
      <div className="relative mx-auto max-w-[1200px] container-x">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Logo light large />
            <p className="mt-8 max-w-xs text-sm leading-7 opacity-70">
              نوراکو · مرجع تخصصی قطعات چرخ‌های خیاطی صنعتی.
              ساده، دقیق، قابل اعتماد — از ۱۳۹۳.
            </p>

            {/* Newsletter */}
            <form className="mt-10 max-w-sm">
              <label htmlFor="nl" className="kicker text-ink-100/60">
                خبرنامه
              </label>
              <div className="mt-3 flex items-center gap-2 border-b border-ink-100/20 pb-2">
                <input
                  id="nl"
                  type="email"
                  placeholder="you@example.com"
                  className="w-full bg-transparent text-sm outline-none placeholder:text-ink-100/40"
                />
                <button
                  type="submit"
                  className="grid h-9 w-9 place-items-center rounded-full border border-ink-100/25 transition-colors hover:bg-ink-800 hover:border-ink-800"
                  aria-label="subscribe"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          </div>

          {columns.map((col) => (
            <div key={col.title} className="lg:col-span-2">
              <div className="kicker text-ink-100/50">{col.title}</div>
              <ul className="mt-5 space-y-3 text-sm">
                {col.items.map((it) => (
                  <li key={it.href + it.label}>
                    <a href={it.href} className="hover-line text-ink-100/80">
                      {it.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="lg:col-span-2">
            <div className="kicker text-ink-100/50">تماس</div>
            <ul className="mt-5 space-y-3 text-sm">
              <li className="opacity-80 leading-6">{c.address}</li>
              {c.phoneLabel ? (
                <li>
                  <a href={c.phoneHref} className="hover-line opacity-80" dir="ltr">
                    {c.phoneLabel}
                  </a>
                </li>
              ) : null}
              <li>
                <a href={`mailto:${c.email}`} className="hover-line opacity-80">
                  {c.email}
                </a>
              </li>
            </ul>
            <div className="mt-6 flex gap-2">
              {[
                { I: Instagram, href: c.instagramHref, label: "اینستاگرام" },
                { I: MessageCircle, href: `mailto:${c.email}`, label: "ایمیل" },
              ].map(({ I, href, label }) => (
                <a
                  key={label}
                  href={href}
                  className="grid h-11 w-11 place-items-center rounded-full border border-ink-100/25 transition-colors hover:bg-ink-800 hover:border-ink-800"
                  aria-label={label}
                >
                  <I className="h-3.5 w-3.5" />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col items-center justify-between gap-3 border-t border-ink-100/12 pt-6 text-[10px] uppercase tracking-widest2 text-ink-100/55 md:flex-row">
          <div>© {new Intl.DateTimeFormat("fa-IR", { year: "numeric" }).format(new Date())} نوراکو · تهران</div>
          <div className="flex gap-6">
            <a href="/shop" className="hover-line">فروشگاه</a>
            <a href="/journal" className="hover-line">مجله</a>
            <a href="/parts" className="hover-line">درخواست قطعه</a>
          </div>
          <div className="text-xs text-ink-100/65">
            با حوصله، برای کارگاه‌های دوخت
          </div>
        </div>
      </div>
    </footer>
  );
}
