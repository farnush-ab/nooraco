import type { Metadata } from "next";
import SiteShell from "@/components/site/SiteShell";
import { pageTitle } from "@/components/site/styles";
import { getContent } from "@/lib/catalog-server";
import { POST_TAG_LABEL } from "@/lib/catalog-types";
import { faDate } from "@/components/site/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "مجله‌ی نوراکو", description: "راهنما، معرفی محصول و خبرهای نوراکو." };

export default async function JournalPage() {
  const { posts } = await getContent();
  return (
    <SiteShell>
      <div className="mx-auto max-w-[1180px] container-x">
        <h1 className={pageTitle}>مجله‌ی نوراکو</h1>
        {posts.length ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => (
              <a key={p.id} href={`/journal/${p.id}`} className="group flex flex-col overflow-hidden rounded-3xl border border-line bg-ink-50">
                <div className="relative aspect-[5/3] bg-ink-900">
                  {p.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.cover} alt="" className="h-full w-full object-cover" />
                  ) : null}
                  <span className="chip absolute right-4 top-4 bg-ink-50/90 text-ink-900">{POST_TAG_LABEL[p.tag]}</span>
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <p className="text-[10px] uppercase tracking-widest2 text-ink-900/55">
                    {faDate(p.publishedAt)} · {p.readMinutes.toLocaleString("fa-IR")} دقیقه
                  </p>
                  <h2 className="mt-3 text-base leading-7 text-ink-900">{p.title}</h2>
                  <p className="mt-2 text-sm leading-7 text-ink-900/70">{p.excerpt}</p>
                </div>
              </a>
            ))}
          </div>
        ) : (
          <p className="mt-8 text-sm text-ink-900/60">هنوز مطلبی منتشر نشده است.</p>
        )}
      </div>
    </SiteShell>
  );
}
