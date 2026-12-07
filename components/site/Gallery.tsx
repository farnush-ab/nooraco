"use client";

import { useState } from "react";
import ProductThumb from "./ProductThumb";

export default function Gallery({ images, name, icon }: { images: string[]; name: string; icon: string }) {
  const [i, setI] = useState(0);
  return (
    <div>
      <div className="aspect-square overflow-hidden rounded-2xl bg-white p-6 ring-1 ring-line">
        <ProductThumb src={images[i]} alt={name} icon={icon} />
      </div>
      {images.length > 1 ? (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {images.map((src, k) => (
            <button
              key={src}
              type="button"
              onClick={() => setI(k)}
              aria-label={`عکس ${(k + 1).toLocaleString("fa-IR")}`}
              aria-pressed={k === i}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border bg-white p-1 ${k === i ? "border-ink-900" : "border-line"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-contain" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
