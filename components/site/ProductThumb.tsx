import { Illus } from "@/components/Bento";

/** عکس محصول، یا اگر عکس ندارد آیکون خطی دسته‌اش (همان نقش‌های لندینگ) */
export default function ProductThumb({ src, alt, icon, className = "" }: { src?: string; alt: string; icon?: string; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} loading="lazy" className={`h-full w-full object-contain ${className}`} />;
  }
  return (
    <div className={`flex h-full w-full items-center justify-center p-[18%] ${className}`} aria-hidden>
      <Illus kind={icon || "gear"} color="#17476b" />
    </div>
  );
}
