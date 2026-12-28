"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { Printer } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import type { LabelItem } from "@/lib/admin/inventory";

const fa = (n: number) => n.toLocaleString("fa-IR");

/** یک برچسب: نام، کد قطعه با بارکد Code128، QR صفحه‌ی محصول، جای قفسه */
function Label({ item, origin, showPrice }: { item: LabelItem; origin: string; showPrice: boolean }) {
  const bar = useRef<SVGSVGElement>(null);
  const [qr, setQr] = useState("");
  useEffect(() => {
    if (bar.current) {
      try {
        JsBarcode(bar.current, item.sku, { format: "CODE128", height: 38, width: 1.4, fontSize: 11, margin: 0, displayValue: true });
      } catch {
        /* کد نامعتبر برای Code128: فقط متن کد می‌ماند */
      }
    }
    QRCode.toString(`${origin}/product/${item.id}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" })
      .then(setQr)
      .catch(() => setQr(""));
  }, [item.sku, item.id, origin]);
  const loc = [item.location.shelf && `قفسه ${item.location.shelf}`, item.location.level && `طبقه ${item.location.level}`, item.location.drawer && `کشو ${item.location.drawer}`].filter(Boolean).join(" · ");
  return (
    <div className="lbl">
      <div className="lbl-text">
        <p className="lbl-name">{item.name}</p>
        {loc ? <p className="lbl-loc">{loc}</p> : null}
        {showPrice && item.price !== null ? <p className="lbl-price">{fa(item.price)} تومان</p> : null}
        <svg ref={bar} className="lbl-bar" role="img" aria-label={`بارکد ${item.sku}`} />
      </div>
      <div className="lbl-qr" aria-label="QR صفحه‌ی محصول" role="img" dangerouslySetInnerHTML={{ __html: qr }} />
    </div>
  );
}

function Labels() {
  const params = useSearchParams();
  const ids = (params.get("ids") || "").split(",").filter(Boolean);
  const key = ids.join(",");
  const [items, setItems] = useState<LabelItem[] | null>(null);
  const [error, setError] = useState("");
  const [copies, setCopies] = useState(1);
  const [showPrice, setShowPrice] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    if (!key) return setItems([]);
    adminFetch<{ items: LabelItem[] }>(`/api/admin/inventory/labels?ids=${encodeURIComponent(key)}`)
      .then((r) => setItems(r.items))
      .catch((e) => setError(e instanceof Error ? e.message : "خواندن برچسب‌ها انجام نشد"));
  }, [key]);

  return (
    <div className="lbl-page">
      <div className="lbl-tools">
        <h1>برچسب انبار</h1>
        <label>
          تعداد از هر کالا{" "}
          <select value={copies} onChange={(e) => setCopies(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 10].map((n) => (
              <option key={n} value={n}>
                {fa(n)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} /> قیمت هم چاپ شود
        </label>
        <button type="button" className="adm-btn adm-btn-primary" onClick={() => window.print()} disabled={!items?.length}>
          <Printer aria-hidden /> چاپ
        </button>
      </div>
      {error ? (
        <p className="adm-form-error" role="alert">
          {error}
        </p>
      ) : !items ? (
        <p className="adm-state">در حال آماده‌سازی…</p>
      ) : !items.length ? (
        <p className="adm-state">کالایی برای برچسب انتخاب نشده است.</p>
      ) : (
        <div className="lbl-grid">
          {items.flatMap((it) => Array.from({ length: copies }, (_, i) => <Label key={`${it.id}-${i}`} item={it} origin={origin} showPrice={showPrice} />))}
        </div>
      )}
    </div>
  );
}

export default function LabelsPage() {
  return (
    <Suspense fallback={<p className="adm-state">در حال آماده‌سازی…</p>}>
      <Labels />
    </Suspense>
  );
}
