import type { Metadata } from "next";
import Proforma from "@/components/site/Proforma";
import { getStoreSettings } from "@/lib/catalog-server";
import { currentCustomer } from "@/lib/site-session";
import "./proforma.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "پیش‌فاکتور | نوراکو", robots: { index: false } };

/** بی پوسته‌ی سایت تا چاپ تمیز باشد */
export default async function ProformaPage() {
  const [settings, me] = await Promise.all([getStoreSettings(), currentCustomer()]);
  const b = settings.brand;
  return (
    <main className="min-h-screen bg-ink-100 py-6">
      <Proforma store={{ name: b.name, slogan: b.slogan, address: b.address, phone: b.phone, email: b.email }} buyer={me?.name || ""} phone={me?.phone || ""} />
    </main>
  );
}
