/* منطق پنل برای محتوای سایت: مقاله‌های مجله، سؤالات متداول و اعداد بخش آمار */
import { AdminError } from "@/lib/admin-error";
import { invalidateStoreCache, toPost } from "@/lib/catalog-server";
import { deleteRemovedMedia } from "@/lib/media-server";
import { toEnDigits } from "@/lib/phone";
import { POST_TAGS, type Faq as FaqT, type Post as PostT, type PostTag, type SiteStat } from "@/lib/catalog-types";
import { Faq } from "@/models/Faq";
import { Post } from "@/models/Post";
import { Settings } from "@/models/Settings";
import { asInput, clean, mediaField, nextSort, ready, text, uniqueId } from "./common";
import type { Model } from "mongoose";

/** تخمین زمان خواندن: ۲۰۰ کلمه در دقیقه، حداقل ۱ */
export function estimateReadMinutes(body: string): number {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.min(60, Math.max(1, Math.ceil(words / 200)));
}

function readMinutesField(v: unknown, body: string): number {
  if (v === undefined || v === null || v === "") return estimateReadMinutes(body);
  const n = Number(toEnDigits(String(v)));
  if (!Number.isInteger(n) || n < 1 || n > 60) throw new AdminError("زمان مطالعه باید بین ۱ تا ۶۰ دقیقه باشد", 400);
  return n;
}

function dateField(v: unknown, fallback: Date): Date {
  if (v === undefined || v === null || v === "") return fallback;
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) throw new AdminError("تاریخ انتشار نامعتبر است", 400);
  return d;
}

async function postFields(raw: unknown, current: PostT | null) {
  const input = asInput(raw);
  const has = (k: string) => k in input;
  const title = has("title") || !current ? text(input.title, 120, "عنوان", true) : current.title;
  const body = has("body") ? text(input.body, 20000, "متن") : current?.body ?? "";
  const tag = (has("tag") ? input.tag : current?.tag ?? "news") as PostTag;
  if (!POST_TAGS.includes(tag)) throw new AdminError("برچسب مطلب نامعتبر است", 400);
  return {
    title,
    excerpt: has("excerpt") ? text(input.excerpt, 300, "خلاصه") : current?.excerpt ?? "",
    body,
    cover: has("cover") ? mediaField(input.cover, "posts") : current?.cover ?? "",
    tag,
    /* اگر متن عوض شد و زمان مطالعه نیامد، دوباره حساب می‌شود */
    readMinutes: has("readMinutes") || has("body") || !current ? readMinutesField(input.readMinutes, body) : current.readMinutes,
    published: has("published") ? input.published === true : current?.published ?? true,
    publishedAt: dateField(input.publishedAt, current ? new Date(current.publishedAt) : new Date()),
  };
}

export async function listPosts(): Promise<PostT[]> {
  await ready();
  return (await Post.find().sort({ publishedAt: -1 }).lean()).map(toPost);
}

export async function createPost(input: unknown): Promise<PostT> {
  await ready();
  const f = await postFields(input, null);
  const id = await uniqueId(Post as unknown as Model<{ id: string }>, "", "post");
  const doc = await Post.create({ ...f, id });
  invalidateStoreCache();
  return toPost(doc.toObject());
}

export async function updatePost(id: string, input: unknown): Promise<PostT> {
  await ready();
  const current = await Post.findOne({ id }).lean();
  if (!current) throw new AdminError("مطلب پیدا نشد", 404);
  const f = await postFields(input, toPost(current));
  const doc = await Post.findOneAndUpdate({ id }, { $set: f }, { returnDocument: "after" }).lean();
  await deleteRemovedMedia(current.cover ? [current.cover] : [], f.cover ? [f.cover] : []);
  invalidateStoreCache();
  return toPost(doc);
}

export async function deletePost(id: string): Promise<void> {
  await ready();
  const current = await Post.findOne({ id }).lean();
  if (!current) throw new AdminError("مطلب پیدا نشد", 404);
  await Post.deleteOne({ id });
  await deleteRemovedMedia(current.cover ? [current.cover] : [], []);
  invalidateStoreCache();
}

/* ---------------- سؤالات متداول ---------------- */

export async function listFaqs(): Promise<FaqT[]> {
  await ready();
  return (await Faq.find().sort({ sort: 1 }).lean()).map((d) => clean<FaqT>(d));
}

function faqFields(raw: unknown, current: FaqT | null) {
  const input = asInput(raw);
  const has = (k: string) => k in input;
  return {
    q: has("q") || !current ? text(input.q, 200, "سؤال", true) : current.q,
    a: has("a") || !current ? text(input.a, 2000, "جواب", true) : current.a,
    published: has("published") ? input.published === true : current?.published ?? true,
  };
}

export async function createFaq(input: unknown): Promise<FaqT> {
  await ready();
  const f = faqFields(input, null);
  const id = await uniqueId(Faq as unknown as Model<{ id: string }>, "", "faq");
  const doc = await Faq.create({ ...f, id, sort: await nextSort(Faq as never) });
  invalidateStoreCache();
  return clean<FaqT>(doc);
}

export async function updateFaq(id: string, input: unknown): Promise<FaqT> {
  await ready();
  const current = await Faq.findOne({ id }).lean();
  if (!current) throw new AdminError("سؤال پیدا نشد", 404);
  const doc = await Faq.findOneAndUpdate({ id }, { $set: faqFields(input, clean<FaqT>(current)) }, { returnDocument: "after" });
  invalidateStoreCache();
  return clean<FaqT>(doc);
}

export async function deleteFaq(id: string): Promise<void> {
  await ready();
  const res = await Faq.deleteOne({ id });
  if (!res.deletedCount) throw new AdminError("سؤال پیدا نشد", 404);
  invalidateStoreCache();
}

export async function moveFaq(id: string, dir: "up" | "down"): Promise<void> {
  await ready();
  const list = await Faq.find().sort({ sort: 1 }).select("id").lean();
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) throw new AdminError("سؤال پیدا نشد", 404);
  const j = dir === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return;
  const ids = list.map((x) => x.id);
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await Promise.all(ids.map((x, k) => Faq.updateOne({ id: x }, { $set: { sort: k } })));
  invalidateStoreCache();
}

/* ---------------- آمار صفحه‌ی اصلی ---------------- */

export async function saveStats(raw: unknown): Promise<SiteStat[]> {
  await ready();
  if (!Array.isArray(raw) || raw.length !== 4) throw new AdminError("دقیقاً چهار ردیف آمار لازم است", 400);
  const stats = raw.map((r, i) => {
    const s = asInput(r);
    const value = Number(toEnDigits(String(s.value ?? "")).replace(/[٬,]/g, ""));
    if (!Number.isFinite(value) || value < 0) throw new AdminError(`عدد ردیف ${(i + 1).toLocaleString("fa-IR")} نامعتبر است`, 400);
    return {
      value,
      suffix: text(s.suffix, 4, "پسوند"),
      label: text(s.label, 30, "عنوان", true),
      en: text(s.en, 30, "عنوان انگلیسی"),
    };
  });
  await Settings.updateOne({ key: "store" }, { $set: { "content.stats": stats } });
  invalidateStoreCache();
  return stats;
}
