"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { POST_TAGS, POST_TAG_LABEL, type Faq, type Post, type PostTag, type SiteStat } from "@/lib/catalog-types";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { ImageInput } from "./ui/ImageInput";
import { Sheet } from "./ui/Sheet";
import { Toggle } from "./ui/Toggle";
import { useAdminAction } from "./ui/useAdminAction";

const fa = (n: number) => n.toLocaleString("fa-IR");
const jalali = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "long" }).format(d);
};

type Tab = "posts" | "faqs" | "stats";
const TABS: { id: Tab; label: string }[] = [
  { id: "posts", label: "مجله" },
  { id: "faqs", label: "سؤالات متداول" },
  { id: "stats", label: "آمار صفحه‌ی اصلی" },
];

interface PostDraft {
  id?: string;
  title: string;
  excerpt: string;
  body: string;
  cover: string[];
  tag: PostTag;
  readMinutes: string;
  published: boolean;
  date: string;
}
const today = () => new Date().toISOString().slice(0, 10);

export function ContentView({ state, reload }: SectionViewProps) {
  const [tab, setTab] = useState<Tab>("posts");
  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>محتوای سایت</h1>
          <p>مطالب مجله، سؤالات متداول و اعداد بخش آمار صفحه‌ی اصلی.</p>
        </div>
      </div>
      <div className="adm-tabs" role="tablist" aria-label="بخش‌های محتوا">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`ct-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`cp-${t.id}`}
            className={tab === t.id ? "on" : ""}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`cp-${tab}`} aria-labelledby={`ct-${tab}`}>
        {tab === "posts" ? <PostsPanel posts={state.content?.posts || []} reload={reload} /> : null}
        {tab === "faqs" ? <FaqsPanel faqs={state.content?.faqs || []} reload={reload} /> : null}
        {tab === "stats" ? <StatsPanel stats={state.settings.content.stats} reload={reload} /> : null}
      </div>
    </div>
  );
}

function PostsPanel({ posts, reload }: { posts: Post[]; reload: () => Promise<void> }) {
  const [draft, setDraft] = useState<PostDraft | null>(null);
  const [removing, setRemoving] = useState<Post | null>(null);
  const { run, busy } = useAdminAction(reload);

  const edit = (p: Post) =>
    setDraft({
      id: p.id,
      title: p.title,
      excerpt: p.excerpt,
      body: p.body,
      cover: p.cover ? [p.cover] : [],
      tag: p.tag,
      readMinutes: String(p.readMinutes),
      published: p.published,
      date: p.publishedAt.slice(0, 10),
    });

  async function save() {
    if (!draft) return;
    const body = {
      title: draft.title,
      excerpt: draft.excerpt,
      body: draft.body,
      cover: draft.cover[0] || "",
      tag: draft.tag,
      readMinutes: draft.readMinutes,
      published: draft.published,
      publishedAt: draft.date ? `${draft.date}T08:00:00.000Z` : "",
    };
    const ok = draft.id
      ? await run(`/api/admin/content/posts/${encodeURIComponent(draft.id)}`, { method: "PATCH", body }, "ذخیره شد")
      : await run("/api/admin/content/posts", { method: "POST", body }, "ذخیره شد");
    if (ok) setDraft(null);
  }

  return (
    <>
      <div className="adm-toolbar adm-toolbar-end">
        <Button
          variant="primary"
          onClick={() => setDraft({ title: "", excerpt: "", body: "", cover: [], tag: "news", readMinutes: "", published: false, date: today() })}
        >
          <Plus aria-hidden /> افزودن مطلب
        </Button>
      </div>
      <DataList
        rows={posts}
        rowKey={(p) => p.id}
        onRowClick={edit}
        caption="مطالب مجله"
        empty="هنوز مطلبی ننوشته‌اید."
        columns={[
          { key: "title", label: "عنوان", primary: true, render: (p) => p.title },
          { key: "tag", label: "برچسب", render: (p) => POST_TAG_LABEL[p.tag] },
          { key: "date", label: "تاریخ", render: (p) => jalali(p.publishedAt) },
          { key: "status", label: "وضعیت", render: (p) => (p.published ? "منتشرشده" : "پیش‌نویس") },
        ]}
        actions={(p) => (
          <Button size="sm" variant="ghost" aria-label={`حذف ${p.title}`} onClick={() => setRemoving(p)}>
            <Trash2 aria-hidden />
          </Button>
        )}
      />
      <Sheet
        open={!!draft}
        wide
        title={draft?.id ? "ویرایش مطلب" : "افزودن مطلب"}
        onClose={() => setDraft(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              انصراف
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={busy}>
              ذخیره
            </Button>
          </>
        }
      >
        {draft ? (
          <form
            className="adm-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Field label="عنوان" htmlFor="post-title" className="span-2">
              <input id="post-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required />
            </Field>
            <Field label="خلاصه" htmlFor="post-excerpt" className="span-2" hint="در کارت مجله‌ی صفحه‌ی اصلی دیده می‌شود">
              <textarea id="post-excerpt" value={draft.excerpt} onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })} />
            </Field>
            <Field label="متن" htmlFor="post-body" className="span-2">
              <textarea id="post-body" className="tall" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            </Field>
            <Field label="برچسب" htmlFor="post-tag">
              <select id="post-tag" value={draft.tag} onChange={(e) => setDraft({ ...draft, tag: e.target.value as PostTag })}>
                {POST_TAGS.map((t) => (
                  <option key={t} value={t}>
                    {POST_TAG_LABEL[t]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="زمان مطالعه (دقیقه)" htmlFor="post-read" hint="خالی = خودکار از روی متن">
              <input id="post-read" inputMode="numeric" dir="ltr" value={draft.readMinutes} onChange={(e) => setDraft({ ...draft, readMinutes: e.target.value })} />
            </Field>
            <Field label="تاریخ انتشار" htmlFor="post-date" hint={draft.date ? jalali(`${draft.date}T08:00:00.000Z`) : undefined}>
              <input id="post-date" type="date" dir="ltr" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </Field>
            <div className="adm-field adm-toggle-field">
              <Toggle checked={draft.published} onChange={(published) => setDraft({ ...draft, published })} label="منتشر شود" />
            </div>
            <div className="span-2">
              <ImageInput kind="posts" label="عکس کاور" max={1} value={draft.cover} onChange={(cover) => setDraft({ ...draft, cover })} />
            </div>
          </form>
        ) : null}
      </Sheet>
      <ConfirmDialog
        open={!!removing}
        title="حذف مطلب"
        message={removing ? `«${removing.title}» حذف شود؟` : ""}
        confirmLabel="حذف"
        tone="danger"
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const p = removing;
          setRemoving(null);
          if (p) await run(`/api/admin/content/posts/${encodeURIComponent(p.id)}`, { method: "DELETE" }, "حذف شد");
        }}
      />
    </>
  );
}

function FaqsPanel({ faqs, reload }: { faqs: Faq[]; reload: () => Promise<void> }) {
  const [draft, setDraft] = useState<{ id?: string; q: string; a: string; published: boolean } | null>(null);
  const [removing, setRemoving] = useState<Faq | null>(null);
  const { run, busy } = useAdminAction(reload);

  async function save() {
    if (!draft) return;
    const body = { q: draft.q, a: draft.a, published: draft.published };
    const ok = draft.id
      ? await run(`/api/admin/content/faqs/${encodeURIComponent(draft.id)}`, { method: "PATCH", body }, "ذخیره شد")
      : await run("/api/admin/content/faqs", { method: "POST", body }, "ذخیره شد");
    if (ok) setDraft(null);
  }
  const move = (f: Faq, dir: "up" | "down") =>
    run(`/api/admin/content/faqs/${encodeURIComponent(f.id)}`, { method: "PATCH", body: { move: dir } }, "ترتیب ذخیره شد");

  return (
    <>
      <div className="adm-toolbar adm-toolbar-end">
        <Button variant="primary" onClick={() => setDraft({ q: "", a: "", published: true })}>
          <Plus aria-hidden /> افزودن سؤال
        </Button>
      </div>
      <DataList
        rows={faqs}
        rowKey={(f) => f.id}
        onRowClick={(f) => setDraft({ id: f.id, q: f.q, a: f.a, published: f.published })}
        caption="سؤالات متداول"
        empty="هنوز سؤالی ثبت نشده است."
        columns={[
          { key: "q", label: "سؤال", primary: true, render: (f) => f.q },
          { key: "status", label: "وضعیت", render: (f) => (f.published ? "نمایش" : "پنهان") },
        ]}
        actions={(f) => (
          <>
            <Button size="sm" variant="ghost" aria-label={`انتقال «${f.q}» به بالا`} onClick={() => void move(f, "up")} disabled={busy}>
              <ArrowUp aria-hidden />
            </Button>
            <Button size="sm" variant="ghost" aria-label={`انتقال «${f.q}» به پایین`} onClick={() => void move(f, "down")} disabled={busy}>
              <ArrowDown aria-hidden />
            </Button>
            <Button size="sm" variant="ghost" aria-label={`حذف «${f.q}»`} onClick={() => setRemoving(f)}>
              <Trash2 aria-hidden />
            </Button>
          </>
        )}
      />
      <Sheet
        open={!!draft}
        title={draft?.id ? "ویرایش سؤال" : "افزودن سؤال"}
        onClose={() => setDraft(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              انصراف
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={busy}>
              ذخیره
            </Button>
          </>
        }
      >
        {draft ? (
          <form
            className="adm-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Field label="سؤال" htmlFor="faq-q" className="span-2">
              <input id="faq-q" value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} required />
            </Field>
            <Field label="جواب" htmlFor="faq-a" className="span-2">
              <textarea id="faq-a" value={draft.a} onChange={(e) => setDraft({ ...draft, a: e.target.value })} required />
            </Field>
            <div className="span-2">
              <Toggle checked={draft.published} onChange={(published) => setDraft({ ...draft, published })} label="نمایش در سایت" />
            </div>
          </form>
        ) : null}
      </Sheet>
      <ConfirmDialog
        open={!!removing}
        title="حذف سؤال"
        message={removing ? `«${removing.q}» حذف شود؟` : ""}
        confirmLabel="حذف"
        tone="danger"
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const f = removing;
          setRemoving(null);
          if (f) await run(`/api/admin/content/faqs/${encodeURIComponent(f.id)}`, { method: "DELETE" }, "حذف شد");
        }}
      />
    </>
  );
}

function StatsPanel({ stats, reload }: { stats: SiteStat[]; reload: () => Promise<void> }) {
  const [rows, setRows] = useState(stats.map((s) => ({ ...s, value: String(s.value) })));
  useEffect(() => setRows(stats.map((s) => ({ ...s, value: String(s.value) }))), [stats]);
  const { run, busy } = useAdminAction(reload);
  const set = (i: number, k: keyof SiteStat, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  return (
    <form
      className="adm-card adm-card-pad"
      onSubmit={(e) => {
        e.preventDefault();
        void run("/api/admin/content/stats", { method: "PUT", body: rows }, "ذخیره شد");
      }}
    >
      <p className="adm-field-hint">چهار عددی که در نوار آمار صفحه‌ی اصلی می‌شمارند.</p>
      {rows.map((r, i) => (
        <fieldset key={i} className="adm-stat-row">
          <legend>ردیف {fa(i + 1)}</legend>
          <Field label={`عدد ردیف ${fa(i + 1)}`} htmlFor={`st-v-${i}`}>
            <input id={`st-v-${i}`} inputMode="numeric" dir="ltr" value={r.value} onChange={(e) => set(i, "value", e.target.value)} />
          </Field>
          <Field label={`پسوند ردیف ${fa(i + 1)}`} htmlFor={`st-s-${i}`} hint="مثلاً + یا ٪">
            <input id={`st-s-${i}`} value={r.suffix} onChange={(e) => set(i, "suffix", e.target.value)} />
          </Field>
          <Field label={`عنوان ردیف ${fa(i + 1)}`} htmlFor={`st-l-${i}`}>
            <input id={`st-l-${i}`} value={r.label} onChange={(e) => set(i, "label", e.target.value)} />
          </Field>
          <Field label={`عنوان انگلیسی ردیف ${fa(i + 1)}`} htmlFor={`st-e-${i}`}>
            <input id={`st-e-${i}`} dir="ltr" value={r.en} onChange={(e) => set(i, "en", e.target.value)} />
          </Field>
        </fieldset>
      ))}
      <div className="adm-form-actions">
        <Button type="submit" variant="primary" disabled={busy}>
          ذخیره‌ی آمار
        </Button>
      </div>
    </form>
  );
}
