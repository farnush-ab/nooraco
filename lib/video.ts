/* لینک ویدیوی محصول ← چیزی که صفحه نشان می‌دهد. لینک قبلاً سمت سرور (videoField) بررسی شده است. */
export type VideoEmbed = { kind: "iframe"; src: string } | { kind: "file"; src: string } | null;

export function videoEmbed(url: string): VideoEmbed {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  if (host === "aparat.com") {
    /* aparat.com/v/HASH */
    const hash = u.pathname.match(/^\/v\/([A-Za-z0-9]+)/)?.[1];
    return hash ? { kind: "iframe", src: `https://www.aparat.com/video/video/embed/videohash/${hash}/vt/frame` } : null;
  }
  if (host === "youtube.com" || host === "youtu.be") {
    const id = host === "youtu.be" ? u.pathname.slice(1) : u.searchParams.get("v") || u.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)/)?.[1] || "";
    return /^[\w-]{6,20}$/.test(id) ? { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}` } : null;
  }
  if (/\.(mp4|webm)$/i.test(u.pathname)) return { kind: "file", src: u.toString() };
  return null;
}
