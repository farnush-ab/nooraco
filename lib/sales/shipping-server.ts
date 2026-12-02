/* ذخیره‌ی روش‌های ارسال (برای بخش «ارسال» پنل در برنامه‌ی ۳ب) */
import { AdminError } from "@/lib/admin-error";
import { getStoreSettings, invalidateStoreCache } from "@/lib/catalog-server";
import { slugify } from "@/lib/text";
import { Settings } from "@/models/Settings";
import { asInput, money, ready, text } from "@/lib/admin/common";
import { isProvince } from "./provinces";
import type { ShippingMethod, ShippingSettings } from "./shipping";

export async function getShippingSettings(): Promise<ShippingSettings> {
  return (await getStoreSettings()).shipping;
}

export async function saveShippingSettings(raw: unknown): Promise<ShippingSettings> {
  await ready();
  const input = asInput(raw);
  const list = Array.isArray(input.methods) ? input.methods : [];
  if (list.length > 12) throw new AdminError("حداکثر ۱۲ روش ارسال", 400);
  const seen = new Set<string>();
  const methods: ShippingMethod[] = list.map((rm, i) => {
    const m = asInput(rm);
    const label = text(m.label, 60, "عنوان روش ارسال", true);
    const id = slugify(typeof m.id === "string" && m.id ? m.id : label) || `method-${i + 1}`;
    if (seen.has(id)) throw new AdminError(`شناسه‌ی روش ارسال تکراری است: ${id}`, 400);
    seen.add(id);
    let provinces: ShippingMethod["provinces"] = "all";
    if (m.provinces !== "all") {
      const ps = Array.isArray(m.provinces) ? m.provinces : [];
      if (!ps.length) throw new AdminError(`برای «${label}» دست‌کم یک استان انتخاب کنید`, 400);
      const bad = ps.find((p) => !isProvince(p));
      if (bad !== undefined) throw new AdminError(`استان نامعتبر: ${String(bad)}`, 400);
      provinces = Array.from(new Set(ps as string[]));
    }
    const fee = money(m.fee, `هزینه‌ی «${label}»`) ?? 0;
    return {
      id,
      label,
      enabled: m.enabled !== false,
      provinces,
      fee,
      eta: text(m.eta, 60, "زمان تحویل"),
      codAllowed: m.codAllowed === true,
      needsAddress: m.needsAddress !== false,
    };
  });
  if (!methods.some((m) => m.enabled)) throw new AdminError("حداقل یک روش ارسال باید فعال باشد", 400);
  const freeShippingOver = money(input.freeShippingOver, "آستانه‌ی ارسال رایگان") ?? 0;
  const shipping: ShippingSettings = { methods, freeShippingOver };
  await Settings.updateOne({ key: "store" }, { $set: { shipping } });
  invalidateStoreCache();
  return getShippingSettings();
}
