import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestDb } from "./helpers/db";

let db: Awaited<ReturnType<typeof startTestDb>>;
let K: typeof import("../lib/admin/content");
let cs: typeof import("../lib/catalog-server");
let Post: typeof import("../models/Post").Post;
let Faq: typeof import("../models/Faq").Faq;

before(async () => {
  db = await startTestDb();
  K = await import("../lib/admin/content");
  cs = await import("../lib/catalog-server");
  ({ Post } = await import("../models/Post"));
  ({ Faq } = await import("../models/Faq"));
  await (await import("../lib/seed")).ensureSeeded();
});
after(async () => db.stop());

const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status?: number; message?: string };
  }
  assert.fail("expected rejection");
};

test("seeds the landing's journal, faq and stats", async () => {
  assert.equal(await Post.countDocuments(), 3);
  assert.equal(await Faq.countDocuments(), 5);
  const content = await cs.getContent();
  assert.deepEqual(content.stats.map((s) => s.value), [12, 6000, 32, 99]);
  assert.equal(content.posts[0].publishedAt.slice(0, 10), "2026-06-08");
});

test("drafts are not public", async () => {
  const p = await K.createPost({ title: "پیش‌نویس", body: "متن", tag: "news", published: false });
  cs.invalidateStoreCache();
  assert.ok(!(await cs.getContent()).posts.some((x) => x.id === p.id));
  await K.updatePost(p.id, { published: true });
  assert.ok((await cs.getContent()).posts.some((x) => x.id === p.id));
});

test("read time is computed from the body when empty", async () => {
  const p = await K.createPost({ title: "طولانی", body: Array.from({ length: 400 }, () => "کلمه").join(" "), tag: "guide" });
  assert.equal(p.readMinutes, 2);
  const q = await K.createPost({ title: "کوتاه", body: "یک", tag: "guide" });
  assert.equal(q.readMinutes, 1);
});

test("post validation", async () => {
  assert.equal((await fail(K.createPost({ title: "", body: "x" }))).status, 400);
  assert.equal((await fail(K.createPost({ title: "x", tag: "spam" }))).status, 400);
  assert.equal((await fail(K.createPost({ title: "x", cover: "https://evil.example/a.png" }))).status, 400);
});

test("faq create, move, delete", async () => {
  const f = await K.createFaq({ q: "سؤال تازه؟", a: "جواب" });
  const ids = (await cs.getContent()).faqs.map((x) => x.id);
  assert.equal(ids[ids.length - 1], f.id);
  await K.moveFaq(f.id, "up");
  const after = (await cs.getContent()).faqs.map((x) => x.id);
  assert.equal(after[after.length - 2], f.id);
  await K.deleteFaq(f.id);
  assert.ok(!(await cs.getContent()).faqs.some((x) => x.id === f.id));
});

test("stats need exactly four valid rows and reach the public catalog", async () => {
  assert.equal((await fail(K.saveStats([{ value: 1, suffix: "", label: "x", en: "" }]))).status, 400);
  const stats = (await cs.getContent()).stats.map((s, i) => (i === 0 ? { ...s, value: "۱۳" } : s));
  const saved = await K.saveStats(stats);
  assert.equal(saved[0].value, 13);
  const route = await import("../app/api/catalog/route");
  const body = await (await route.GET()).json();
  assert.equal(body.content.stats[0].value, 13);
  assert.equal(body.content.faqs.length, 5);
});
