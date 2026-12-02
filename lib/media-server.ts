import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { AdminError } from "@/lib/admin-error";
import { MEDIA_MAX_BYTES, isMediaKind, isMediaUrl, type MediaKind } from "@/lib/media";

export { isMediaUrl };

const FILE_RE = /^[0-9]+-[a-f0-9]{12}\.(jpg|png|webp)$/;
const TYPE_BY_EXT: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export function mediaRoot(): string {
  return process.env.UPLOAD_ROOT || path.join(process.cwd(), "uploads");
}

/** نوع واقعی فایل از بایت‌های اولش — به file.type که مرورگر/مهاجم می‌فرستد اعتماد نمی‌کنیم */
function sniff(buf: Uint8Array): "jpg" | "png" | "webp" | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length >= 8 && PNG.every((b, i) => buf[i] === b)) return "png";
  const ascii = (a: number, b: number) => String.fromCharCode(...buf.slice(a, b));
  if (buf.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  return null;
}

export async function saveMedia(kind: MediaKind, file: File): Promise<string> {
  if (!isMediaKind(kind)) throw new AdminError("نوع عکس نامعتبر است", 400);
  if (file.size > MEDIA_MAX_BYTES) throw new AdminError("حجم عکس حداکثر ۲ مگابایت است", 400);
  const buf = new Uint8Array(await file.arrayBuffer());
  const ext = sniff(buf);
  if (!ext) throw new AdminError("فقط عکس JPEG، PNG یا WebP مجاز است", 400);
  const dir = path.join(mediaRoot(), kind);
  await mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, name), buf);
  return `/api/media/${kind}/${name}`;
}

export async function readMedia(kind: string, file: string): Promise<{ body: Buffer; type: string } | null> {
  if (!isMediaKind(kind) || !FILE_RE.test(file)) return null;
  try {
    const body = await readFile(path.join(mediaRoot(), kind, file));
    return { body, type: TYPE_BY_EXT[file.split(".").pop() as string] };
  } catch {
    return null;
  }
}

export async function deleteMedia(url: string): Promise<void> {
  if (!isMediaUrl(url)) return;
  const [, , , kind, file] = url.split("/");
  try {
    await unlink(path.join(mediaRoot(), kind, file));
  } catch {
    /* already gone */
  }
}

/** عکس‌هایی که در prev بودند و در next نیستند پاک می‌شوند */
export async function deleteRemovedMedia(prev: string[], next: string[]): Promise<void> {
  const keep = new Set(next);
  await Promise.all(prev.filter((u) => !keep.has(u)).map((u) => deleteMedia(u)));
}
