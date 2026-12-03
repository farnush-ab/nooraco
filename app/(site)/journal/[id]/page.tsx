import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteShell from "@/components/site/SiteShell";
import { getContent } from "@/lib/catalog-server";
import { POST_TAG_LABEL } from "@/lib/catalog-types";
import { faDate } from "@/components/site/format";

export const dynamic = "force-dynamic";

async function find(id: string) {
  const { posts } = await getContent();
  return posts.find((p) => p.id === id) || null;
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const p = await find(params.id);
  return p ? { title: `${p.title} | مجله‌ی نوراکو`, description: p.excerpt } : { title: "مطلب پیدا نشد | نوراکو" };
}

export default async function PostPage({ params }: { params: { id: string } }) {
  const p = await find(params.id);
  if (!p) notFound();
  return (
    <SiteShell>
      <article className="mx-auto max-w-[760px] container-x">
        <a href="/journal" className="text-xs text-ink-900/60 hover-line">
          ← مجله
        </a>
        <p className="mt-6 text-[10px] uppercase tracking-widest2 text-ink-900/55">
          {POST_TAG_LABEL[p.tag]} · {faDate(p.publishedAt)} · {p.readMinutes.toLocaleString("fa-IR")} دقیقه
        </p>
        <h1 className="display mt-3 text-2xl leading-snug text-ink-900 sm:text-4xl">{p.title}</h1>
        {p.excerpt ? <p className="mt-4 text-base leading-8 text-ink-900/70">{p.excerpt}</p> : null}
        {p.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.cover} alt="" className="mt-8 w-full rounded-3xl object-cover" />
        ) : null}
        <div className="mt-8 whitespace-pre-line text-base leading-9 text-ink-900/85">{p.body}</div>
      </article>
    </SiteShell>
  );
}
