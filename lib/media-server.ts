import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { del as blobDel, get as blobGet, put as blobPut } from "@vercel/blob";
import { AdminError } from "@/lib/admin-error";
import { DOC_MAX_BYTES, MEDIA_MAX_BYTES, isMediaKind, isMediaUrl, type MediaKind } from "@/lib/media";

export { isMediaUrl };

const FILE_RE = /^[0-9]+-[a-f0-9]{12}\.(jpg|png|webp|pdf)$/;
const TYPE_BY_EXT: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

/** روی ورسل دیسک ماندگار نیست: اگر Blob وصل باشد عکس‌ها آنجا (خصوصی) می‌روند؛ آدرس‌ها همان /api/media/… می‌مانند */
export function usesBlob(): boolean {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

export function mediaRoot(): string {
  return process.env.UPLOAD_ROOT || path.join(process.cwd(), "uploads");
}

/** نوع واقعی فایل از بایت‌های اولش — به file.type که مرورگر/مهاجم می‌فرستد اعتماد نمی‌کنیم */
function sniff(buf: Uint8Array): "jpg" | "png" | "webp" | "pdf" | null {
  if (buf.length >= 5 && String.fromCharCode(...buf.slice(0, 5)) === "%PDF-") return "pdf";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length >= 8 && PNG.every((b, i) => buf[i] === b)) return "png";
  const ascii = (a: number, b: number) => String.fromCharCode(...buf.slice(a, b));
  if (buf.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  return null;
}

export async function saveMedia(kind: MediaKind, file: File): Promise<string> {
  if (!isMediaKind(kind)) throw new AdminError("نوع عکس نامعتبر است", 400);
  const isDoc = kind === "docs";
  if (isDoc && file.size > DOC_MAX_BYTES) throw new AdminError("حجم فایل حداکثر ۴ مگابایت است", 400);
  if (!isDoc && file.size > MEDIA_MAX_BYTES) throw new AdminError("حجم عکس حداکثر ۲ مگابایت است", 400);
  const buf = new Uint8Array(await file.arrayBuffer());
  const ext = sniff(buf);
  if (isDoc && ext !== "pdf") throw new AdminError("فقط فایل PDF مجاز است", 400);
  if (!isDoc && (!ext || ext === "pdf")) throw new AdminError("فقط عکس JPEG، PNG یا WebP مجاز است", 400);
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
  if (usesBlob()) {
    await blobPut(`${kind}/${name}`, Buffer.from(buf), {
      access: "private",
      addRandomSuffix: false,
      contentType: TYPE_BY_EXT[ext as string],
    });
  } else {
    const dir = path.join(mediaRoot(), kind);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), buf);
  }
  return `/api/media/${kind}/${name}`;
}

export async function readMedia(kind: string, file: string): Promise<{ body: Buffer; type: string } | null> {
  if (!isMediaKind(kind) || !FILE_RE.test(file) || (kind === "docs") !== file.endsWith(".pdf")) return null;
  const type = TYPE_BY_EXT[file.split(".").pop() as string];
  try {
    if (usesBlob()) {
      const got = await blobGet(`${kind}/${file}`, { access: "private" });
      if (!got || got.statusCode !== 200) return null;
      return { body: Buffer.from(await new Response(got.stream).arrayBuffer()), type };
    }
    const body = await readFile(path.join(mediaRoot(), kind, file));
    return { body, type };
  } catch {
    return null;
  }
}

export async function deleteMedia(url: string): Promise<void> {
  if (!isMediaUrl(url)) return;
  const [, , , kind, file] = url.split("/");
  try {
    if (usesBlob()) await blobDel(`${kind}/${file}`);
    else await unlink(path.join(mediaRoot(), kind, file));
  } catch {
    /* already gone */
  }
}

/** عکس‌هایی که در prev بودند و در next نیستند پاک می‌شوند */
export async function deleteRemovedMedia(prev: string[], next: string[]): Promise<void> {
  const keep = new Set(next);
  await Promise.all(prev.filter((u) => !keep.has(u)).map((u) => deleteMedia(u)));
}
