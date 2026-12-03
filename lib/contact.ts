/* اطلاعات تماس از تنظیمات فروشگاه، با شکل نمایش و لینک — بدون وابستگی سرور */
export interface ContactInfo {
  phone: string;
  email: string;
  instagram: string;
  address: string;
}

const toFa = (s: string) => s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

export function contactView(c: ContactInfo | undefined | null) {
  const phone = c?.phone?.trim() || "";
  const ig = (c?.instagram || "").replace(/^@/, "").trim();
  return {
    phoneLabel: phone ? toFa(phone) : "۰۲۱ — ۰۰۰ ۰۰ ۰۰۰",
    phoneHref: phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : "tel:+982100000000",
    email: c?.email?.trim() || "hello@nooraco.ir",
    instagram: ig ? `@${ig}` : "@nooraco.ir",
    instagramHref: `https://instagram.com/${ig || "nooraco.ir"}`,
    address: c?.address?.trim() || "تهران، خ. جمهوری، پاساژ علاءالدین، ط. ۲",
  };
}
