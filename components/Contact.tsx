"use client";
import { motion } from "framer-motion";
import { ArrowUpLeft, Instagram, MessageCircle, Phone } from "lucide-react";
import Magnetic from "./ui/Magnetic";
import { contactView, type ContactInfo } from "@/lib/contact";

export default function Contact({ info }: { info?: ContactInfo | null } = {}) {
  const c = contactView(info);
  return (
    <section id="contact" className="relative overflow-hidden py-12 sm:py-20">
      <div className="mx-auto max-w-[1180px] container-x">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9 }}
          className="relative overflow-hidden rounded-3xl bg-ink-900 text-ink-100 p-6 sm:p-10 lg:p-12"
        >
          <div className="blob -right-10 -top-10 h-72 w-72 bg-ink-800/40" />
          <div className="blob -bottom-16 -left-10 h-96 w-96 bg-ink-800/60" />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                "radial-gradient(rgba(174,188,197,0.22) 1px, transparent 1px)",
              backgroundSize: "22px 22px",
            }}
          />

          <div className="relative grid gap-12 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <div className="flex items-center gap-3 text-xs text-ink-100/60">
                <span>۰۸ · تماس</span>
                <span className="h-px w-8 bg-ink-50/25" />
              </div>
              <h2 className="display mt-4 text-[7vw] leading-[0.98] sm:text-[4vw] lg:text-[3vw]">
                با ما <span className="text-ink-300">صحبت</span> کنید
              </h2>
              <p className="mt-6 max-w-xl text-sm leading-8 text-ink-100/75 sm:text-base">
                دنبال قطعه‌ی خاصی هستید یا سؤال فنی دارید؟ همکاران ما آماده‌ی
                راهنمایی و ارسال پیش‌فاکتور اختصاصی هستند.
              </p>
            </div>
            <div className="flex flex-col gap-3 lg:col-span-4 lg:items-end">
              {c.phoneLabel ? (
              <Magnetic strength={0.3}>
                <a
                  href={c.phoneHref}
                  className="sheen group inline-flex items-center gap-3 rounded-full bg-ink-50 px-6 py-4 text-ink-900 transition-colors hover:bg-ink-300"
                >
                  <Phone className="h-4 w-4" />
                  <span className="serif text-lg" dir="ltr">{c.phoneLabel}</span>
                </a>
              </Magnetic>
              ) : null}
              <a
                href="/parts"
                className={
                  c.phoneLabel
                    ? "hover-line text-xs text-ink-100/80"
                    : "inline-flex items-center gap-2 rounded-full bg-accent px-6 py-4 text-sm text-ink-50 transition-colors hover:bg-accent-600"
                }
              >
                ارسال درخواست قطعه →
              </a>
            </div>
          </div>

          {/* channels row */}
          <div className="relative mt-14 grid gap-3 border-t border-ink-100/20 pt-8 sm:grid-cols-3">
            {[
              { Icon: Phone, k: "تلفن", v: c.phoneLabel, href: c.phoneHref },
              { Icon: MessageCircle, k: "ایمیل", v: c.email, href: `mailto:${c.email}` },
              { Icon: Instagram, k: "اینستاگرام", v: c.instagram, href: c.instagramHref },
            ].filter((ch) => ch.v).map((ch, i) => (
              <a
                key={i}
                href={ch.href}
                className="group flex items-center justify-between gap-4 rounded-2xl border border-ink-100/15 px-5 py-4 transition-colors hover:bg-ink-50/5"
              >
                <div className="flex items-center gap-3">
                  <ch.Icon className="h-4 w-4 text-ink-500" />
                  <div>
                    <div className="kicker text-ink-100/55">{ch.k}</div>
                    <div className="serif mt-0.5 text-base" dir={i === 0 ? "ltr" : undefined}>
                      {ch.v}
                    </div>
                  </div>
                </div>
                <ArrowUpLeft className="h-4 w-4 opacity-40 transition-all group-hover:-rotate-45 group-hover:opacity-100" />
              </a>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
