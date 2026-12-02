import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

let dir = "";
let M: typeof import("../lib/media-server");

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "nooraco-media-"));
  process.env.UPLOAD_ROOT = dir;
  M = await import("../lib/media-server");
});
after(async () => rm(dir, { recursive: true, force: true }));

const png = async () => new File([await readFile(path.join(__dirname, "fixtures/logo.png"))], "logo.png", { type: "image/png" });
const exists = (p: string) => access(p).then(() => true, () => false);

test("accepts a real PNG and serves it with its type", async () => {
  const url = await M.saveMedia("products", await png());
  assert.match(url, /^\/api\/media\/products\/\d+-[a-f0-9]{12}\.png$/);
  const [, , , kind, file] = url.split("/");
  const got = await M.readMedia(kind, file);
  assert.equal(got?.type, "image/png");
  assert.ok(got && got.body.length > 20);
});

test("rejects HTML renamed to .jpg with an image MIME", async () => {
  const f = new File(["<html><script>alert(1)</script></html>"], "x.jpg", { type: "image/jpeg" });
  await assert.rejects(M.saveMedia("products", f), /JPEG، PNG یا WebP/);
});

test("rejects SVG", async () => {
  const f = new File(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], "x.svg", { type: "image/svg+xml" });
  await assert.rejects(M.saveMedia("brands", f), /JPEG، PNG یا WebP/);
});

test("rejects files over 2MB", async () => {
  const head = await readFile(path.join(__dirname, "fixtures/logo.png"));
  const big = new File([head, new Uint8Array(2 * 1024 * 1024)], "big.png", { type: "image/png" });
  await assert.rejects(M.saveMedia("products", big), /۲ مگابایت/);
});

test("readMedia refuses path traversal and unknown kinds", async () => {
  assert.equal(await M.readMedia("products", "../../package.json"), null);
  assert.equal(await M.readMedia("products", "..%2F..%2Fpackage.json"), null);
  assert.equal(await M.readMedia("secrets", "1-aaaaaaaaaaaa.png"), null);
  assert.equal(await M.readMedia("products", "1-aaaaaaaaaaaa.png"), null);
});

test("isMediaUrl checks the kind", async () => {
  const url = await M.saveMedia("brands", await png());
  assert.equal(M.isMediaUrl(url), true);
  assert.equal(M.isMediaUrl(url, "brands"), true);
  assert.equal(M.isMediaUrl(url, "products"), false);
  assert.equal(M.isMediaUrl("https://evil.example/x.png"), false);
});

test("deleteRemovedMedia deletes only the dropped files", async () => {
  const a = await M.saveMedia("products", await png());
  const b = await M.saveMedia("products", await png());
  await M.deleteRemovedMedia([a, b], [b]);
  assert.equal(await exists(path.join(dir, "products", path.basename(a))), false);
  assert.equal(await exists(path.join(dir, "products", path.basename(b))), true);
  await M.deleteMedia("https://evil.example/x.png"); // نادیده گرفته می‌شود
});

test("media route answers with type, nosniff and long cache", async () => {
  const url = await M.saveMedia("posts", await png());
  const [, , , kind, file] = url.split("/");
  const route = await import("../app/api/media/[kind]/[file]/route");
  const res = await route.GET(new Request("http://x" + url), { params: { kind, file } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/png");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.match(res.headers.get("cache-control") || "", /immutable/);
  const missing = await route.GET(new Request("http://x"), { params: { kind: "posts", file: "1-aaaaaaaaaaaa.png" } });
  assert.equal(missing.status, 404);
});
