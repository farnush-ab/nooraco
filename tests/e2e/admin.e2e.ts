/* صفحه‌ها و جریان‌های پنل ادمین برای تست مرورگر (با نشست owner) */
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { Page } from "playwright";
import { expectNoHorizontalScroll, inViewport, sessionFor, type Check, type PageCase } from "./harness";

const owner = () => sessionFor("owner", "09120004444");

/* ---------- داده‌ی فروش برای بخش‌های فروش (در همان دیتابیس سرورِ تست) ---------- */

/** سفارش‌های تست برای هر عرض: یکی آنلاینِ پرداخت‌نشده با آدرس، یکی حضوری با پرداخت در محل */
export const salesFixture: Record<number, { online: string; pickup: string; customerPhone: string }> = {};

export async function seedSales(width: number) {
  /* یک‌بار برای هر عرض؛ بیشتر از آن به سقف «۵ سفارش در ساعت» همان شماره می‌خورد */
  if (salesFixture[width]) return;
  process.env.AQAYEPARDAKHT_SANDBOX = "1";
  await (await import("../../lib/mongodb")).dbConnect();
  await (await import("../../lib/seed")).ensureSeeded();
  const { seedSalesProducts, setSettings, ADDRESS } = await import("../helpers/sales");
  const { createOrder } = await import("../../lib/sales/orders");
  const { User } = await import("../../models/User");
  await seedSalesProducts();
  await setSettings({ "features.onlinePay": true });
  const phone = width === 390 ? "09135550390" : "09135551280";
  const u = await User.findOneAndUpdate({ phone }, { $set: { name: `خریدار ${width}` } }, { upsert: true, returnDocument: "after" });
  const user = { id: String(u._id), phone };
  const online = await createOrder({ lines: [{ productId: "t-belt", qty: 2 }], address: ADDRESS, shippingMethod: "post", pay: "online" }, user);
  const pickup = await createOrder({ lines: [{ productId: "t-belt", qty: 1 }], shippingMethod: "pickup", pay: "cod" }, user);
  salesFixture[width] = { online: online.orderNo, pickup: pickup.orderNo, customerPhone: phone };
}

/** منتظر بارگذاری پنل؛ عنوان نوار بالا را برمی‌گرداند */
export async function panelTitle(page: Page): Promise<string> {
  await page.locator(".adm-topbar-title").waitFor({ timeout: 30_000 });
  return (await page.locator(".adm-topbar-title").textContent())?.trim() || "";
}

const drawerFocusCheck: Check = async (page, width) => {
  const label = `/admin?s=dashboard@${width}`;
  assert.equal(await panelTitle(page), "داشبورد", `${label}: title`);
  if (width >= 1024) return;
  await page.locator(".adm-menu-toggle").click();
  await page.waitForTimeout(350);
  for (let i = 0; i < 40; i++) await page.keyboard.press("Tab");
  const inside = await page.evaluate(() => !!document.activeElement?.closest(".adm-sidebar"));
  assert.equal(inside, true, `${label}: focus escaped the open drawer`);
  assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden", `${label}: page behind should not scroll`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);
  assert.equal(await inViewport(page, ".adm-sidebar"), false, `${label}: Esc should close`);
  assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("adm-menu-toggle")), true, `${label}: focus returns to toggle`);
  assert.equal(await page.evaluate(() => document.body.style.overflow), "", `${label}: scroll restored`);
  await expectNoHorizontalScroll(page, label);
};

const unknownSectionCheck: Check = async (page, width) => {
  assert.equal(await panelTitle(page), "داشبورد", `/admin?s=nonsense@${width}: falls back to dashboard`);
};

const FIXTURE_PNG = path.join(__dirname, "..", "fixtures", "logo.png");

/** متن قابل‌دیدن (جدول در دسکتاپ یا کارت در موبایل) */
export const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();

/** پیام toast با این متن ظاهر شود */
export async function expectToast(page: Page, text: string | RegExp) {
  await page.locator(".adm-toast").filter({ hasText: text }).first().waitFor({ timeout: 15_000 });
}

const categoriesCheck: Check = async (page, width) => {
  const label = `/admin?s=categories@${width}`;
  assert.equal(await panelTitle(page), "دسته‌بندی‌ها", label);
  const name = `سوزن آزمایشی ${width}`;
  await page.getByRole("button", { name: "افزودن دسته" }).click();
  await page.getByLabel("نام دسته").fill(name);
  await page.getByLabel("نام انگلیسی").fill(`test needles ${width}`);
  await page.getByLabel("دسته‌ی والد").selectOption({ label: "سوزن" });
  await expectNoHorizontalScroll(page, `${label} form`);
  await page.getByRole("button", { name: "ذخیره", exact: true }).click();
  await expectToast(page, "ذخیره شد");
  await visible(page, name).waitFor();
  // حذف «سوزن» که محصول و زیردسته دارد → رد
  await page.getByRole("button", { name: "حذف سوزن", exact: true }).filter({ visible: true }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "حذف" }).click();
  await expectToast(page, /محصول/);
  await expectNoHorizontalScroll(page, label);
};

const brandsCheck: Check = async (page, width) => {
  const label = `/admin?s=brands@${width}`;
  assert.equal(await panelTitle(page), "برندها", label);
  const name = `SIRUBA Test ${width}`;
  await page.getByRole("button", { name: "افزودن برند" }).click();
  await page.getByLabel("نام برند").fill(name);
  await page.getByRole("dialog").locator('input[type="file"]').setInputFiles(FIXTURE_PNG);
  await page.getByRole("dialog").locator(".adm-image img").first().waitFor({ timeout: 15_000 });
  await page.getByRole("button", { name: "ذخیره", exact: true }).click();
  await expectToast(page, "ذخیره شد");
  await visible(page, name).waitFor();
  assert.ok(await page.locator(`img[alt="لوگوی ${name}"]`).filter({ visible: true }).count(), `${label}: logo shown`);
  await expectNoHorizontalScroll(page, label);
};

const machinesCheck: Check = async (page, width) => {
  const label = `/admin?s=machines@${width}`;
  assert.equal(await panelTitle(page), "مدل‌های چرخ", label);
  const model = `F007-${width}`;
  await page.getByRole("button", { name: "افزودن مدل" }).click();
  const dialog = page.getByRole("dialog");
  /* برند چرخ جدا از برند قطعه است؛ برند تازه از همین فرم ساخته می‌شود */
  await dialog.getByLabel("برند چرخ").selectOption({ label: "+ برند تازه…" });
  await dialog.getByLabel("نام برند تازه").fill("SIRUBA");
  await dialog.getByLabel("کد مدل").fill(model.toLowerCase());
  await dialog.getByLabel("نوع چرخ").selectOption({ label: "میاندوز" });
  await page.getByRole("button", { name: "ذخیره", exact: true }).click();
  await expectToast(page, "ذخیره شد");
  await visible(page, model).waitFor();
  await page.getByRole("button", { name: `حذف SIRUBA ${model}` }).filter({ visible: true }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "حذف" }).click();
  await expectToast(page, "حذف شد");
  await expectNoHorizontalScroll(page, label);
};

const productsCheck: Check = async (page, width) => {
  const label = `/admin?s=products@${width}`;
  assert.equal(await panelTitle(page), "محصولات", label);
  const sku = `DBX1-90-${width}`;
  const dialog = page.getByRole("dialog");

  await page.getByRole("button", { name: "افزودن محصول" }).click();
  await dialog.getByLabel("نام محصول").fill("سوزن DBx1 سایز ۹۰");
  await dialog.getByLabel("کد قطعه").fill(sku.toLowerCase());
  await dialog.getByLabel("دسته", { exact: true }).selectOption({ label: "سوزن" });
  await dialog.getByLabel("برند قطعه").selectOption({ label: "PIN" });
  // نقطه‌ی هزارگان: راهنما همان چیزی را نشان می‌دهد که سرور ذخیره می‌کند
  await dialog.getByLabel("قیمت خرده‌فروشی").fill("۲۵۰.۰۰۰");
  await dialog.getByText("۲۵۰٬۰۰۰ تومان").waitFor();
  await dialog.getByLabel("قیمت خرده‌فروشی").fill("12.5");
  await dialog.getByText("قیمت اعشار ندارد", { exact: false }).waitFor();
  await dialog.getByLabel("قیمت خرده‌فروشی").fill("۱۲۰۰۰۰");
  await dialog.getByText("۱۲۰٬۰۰۰ تومان").waitFor();
  await dialog.locator('input[type="file"][accept^="image"]').setInputFiles(FIXTURE_PNG);
  await dialog.locator(".adm-image img").first().waitFor({ timeout: 15_000 });
  await expectNoHorizontalScroll(page, `${label} form`);
  await dialog.getByRole("button", { name: "ذخیره و افزودن مشابه" }).click();
  await expectToast(page, "ذخیره شد");
  // فرم باز می‌ماند با همان دسته، و کد خالی
  assert.equal(await dialog.getByLabel("کد قطعه").inputValue(), "", `${label}: sku cleared`);
  assert.equal(await dialog.getByLabel("دسته", { exact: true }).inputValue(), "needles", `${label}: category kept`);
  // کد تکراری → پیام کنار فیلد کد
  await dialog.getByLabel("نام محصول").fill("تکراری");
  await dialog.getByLabel("کد قطعه").fill("pin-dbx1-100");
  await dialog.getByRole("button", { name: "ذخیره", exact: true }).click();
  await dialog.locator("#p-sku-error").filter({ hasText: "کد قطعه تکراری است" }).waitFor();
  await dialog.getByRole("button", { name: "بستن" }).click();

  // جستجو → یک نتیجه → ویرایش قیمت
  await page.getByLabel("جستجوی محصول").fill(sku);
  await page.locator(".adm-result-count").filter({ hasText: "۱ محصول" }).waitFor();
  await visible(page, sku).click();
  await dialog.getByLabel("قیمت خرده‌فروشی").fill("130000");
  /* سند ۳.۰: قیمت عمده، شمارش موجودی، سازگاری با پایلوت JACK A5-AMH و تأیید فنی */
  await dialog.getByLabel("قیمت عمده").fill("110000");
  await dialog.getByLabel("حداقل تعداد عمده").fill("10");
  await dialog.getByRole("switch", { name: "شمارش موجودی" }).click();
  await dialog.getByLabel("موجودی انبار").fill("3");
  await dialog.getByLabel("حداقل موجودی").fill("5");
  await dialog.getByLabel("قفسه").fill("A");
  await dialog.locator("summary", { hasText: "سازگاری و قطعات مرتبط" }).click();
  await dialog.getByLabel("مدل‌های چرخ سازگار").fill("A5");
  await dialog.getByRole("checkbox", { name: "A5-AMH" }).check();
  await dialog.getByRole("switch", { name: "سازگاری را بررسی کردم؛ با ذخیره تأیید شود" }).click();
  await expectNoHorizontalScroll(page, `${label} full form`);
  await dialog.getByRole("button", { name: "ذخیره", exact: true }).click();
  await expectToast(page, "ذخیره شد");
  await visible(page, "۱۳۰٬۰۰۰").waitFor();
  /* ۳ عدد با حداقل ۵ = رو به اتمام */
  await visible(page, "رو به اتمام").waitFor();
  await visible(page, sku).click();
  await dialog.locator(".adm-badge.ok", { hasText: "تأییدشده" }).waitFor();
  await dialog.locator("summary", { hasText: "تاریخچه‌ی قیمت" }).waitFor();
  await dialog.getByRole("button", { name: "بستن" }).first().click();

  // حذف
  await visible(page, sku).click();
  await dialog.getByRole("button", { name: "حذف محصول" }).click();
  await page.getByRole("dialog", { name: "حذف محصول" }).getByRole("button", { name: "حذف" }).click();
  await expectToast(page, "حذف شد");
  await visible(page, "نتیجه‌ای پیدا نشد").waitFor();
  await expectNoHorizontalScroll(page, label);
};

const csvCheck: Check = async (page, width) => {
  const label = `/admin?s=products(csv)@${width}`;
  assert.equal(await panelTitle(page), "محصولات", label);
  await page.getByRole("button", { name: "ورود و خروج اکسل" }).click();
  const dialog = page.getByRole("dialog", { name: "ورود و خروج اکسل" });
  const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("link", { name: "قالب خالی" }).click()]);
  assert.match(download.suggestedFilename(), /\.xlsx$/, `${label}: template filename`);

  const header = "sku,name,category,brand,price";
  const dir = await mkdtemp(path.join(tmpdir(), "nooraco-csv-"));
  const bad = path.join(dir, "bad.csv");
  await writeFile(bad, `${header}\nCSV-A-${width},الف,needles,,1000\nCSV-B-${width},,needles,,1000\n`);
  await dialog.locator('input[type="file"]').setInputFiles(bad);
  await dialog.getByText("سطر ۳").waitFor({ timeout: 15_000 });

  const good = path.join(dir, "good.csv");
  await writeFile(good, `${header}\nCSV-A-${width},الف,needles,,1000\nCSV-B-${width},ب,سوزن,PIN,۲۰۰۰\n`);
  await dialog.locator('input[type="file"]').setInputFiles(good);
  await dialog.getByText("۲ محصول جدید").waitFor({ timeout: 15_000 });

  // اکسل: خروجی همه‌ی محصولات، همان فایل برمی‌گردد و چیزی تازه ساخته نمی‌شود
  const [xlsx] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("link", { name: "خروجی اکسل همه‌ی محصولات" }).click()]);
  assert.match(xlsx.suggestedFilename(), /\.xlsx$/, `${label}: export filename`);
  const exported = path.join(dir, "export.xlsx");
  await xlsx.saveAs(exported);
  await dialog.locator('input[type="file"]').setInputFiles(exported);
  await dialog.getByText(/۰ محصول جدید، [۰-۹]+ به‌روز شد/).waitFor({ timeout: 20_000 });
  await expectNoHorizontalScroll(page, label);
};

const activityCheck: Check = async (page, width) => {
  const label = `/admin?s=activity@${width}`;
  assert.equal(await panelTitle(page), "فعالیت کارکنان", label);
  await page.getByLabel("کارمند").waitFor();
  await page.getByRole("tab", { name: "تغییرات قیمت" }).click();
  await page.getByLabel("جست‌وجوی کالا").waitFor();
  await page.getByText(/هنوز تغییر قیمتی ثبت نشده است|تومان|تماس بگیرید/).locator("visible=true").first().waitFor();
  await expectNoHorizontalScroll(page, `${label} prices`);
  await page.getByRole("tab", { name: "عملکرد کارکنان" }).click();
  await page.getByRole("tab", { name: "۳۰ روز اخیر" }).waitFor();
  await page.locator("main").getByText(/— مدیر/).locator("visible=true").first().waitFor();
  await expectNoHorizontalScroll(page, label);
};

const backupCheck: Check = async (page, width) => {
  const label = `/admin?s=backup@${width}`;
  assert.equal(await panelTitle(page), "پشتیبان‌گیری", label);
  const rows = page.locator(".adm-backup-list li");
  const before = (await rows.count()) ? await rows.first().getAttribute("data-file") : "";
  await page.getByRole("button", { name: "پشتیبان‌گیری همین حالا" }).click();
  await expectToast(page, "پشتیبان گرفته و آزمون شد");
  await page.getByRole("region", { name: "وضعیت پشتیبان" }).getByText(/(^|\s)موفق/).waitFor();
  /* تا فهرست تازه نشده، ردیف اول هنوز پشتیبان قبلی است */
  await page.waitForFunction((prev) => (document.querySelector(".adm-backup-list li")?.getAttribute("data-file") || prev) !== prev, before);
  const first = rows.first();
  await first.getByRole("button", { name: "آزمون بازیابی" }).click();
  const status = first.getByRole("status");
  await status.waitFor({ timeout: 30_000 }).catch(async (err) => {
    const toasts = await page.locator(".adm-toast").allTextContents();
    const texts = await rows.allTextContents();
    if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `backup-fail-${width}.png`), fullPage: true });
    throw new Error(`${label}: no restore-test result; toasts: ${toasts.join(" | ")}; rows: ${texts.slice(0, 4).join(" || ")} — ${err}`);
  });
  const statusText = (await status.textContent()) || "";
  assert.match(statusText, /آزمون موفق/, `${label}: restore test — ${statusText}`);
  await first.getByRole("button", { name: "بازیابی…" }).click();
  const dialog = page.getByRole("dialog", { name: "بازیابی از پشتیبان" });
  const go = dialog.getByRole("button", { name: "بازیابی کن" });
  assert.equal(await go.isDisabled(), true, `${label}: restore needs the confirm word`);
  await dialog.getByLabel(/برای تأیید بنویسید/).fill("بازیابی");
  assert.equal(await go.isDisabled(), false, `${label}: confirm word unlocks restore`);
  await expectNoHorizontalScroll(page, `${label} restore dialog`);
  await dialog.getByRole("button", { name: "انصراف" }).click();
  await expectNoHorizontalScroll(page, label);
};

const contentCheck: Check = async (page, width) => {
  const label = `/admin?s=content@${width}`;
  assert.equal(await panelTitle(page), "محتوای سایت", label);
  const dialog = page.getByRole("dialog");
  const title = `مطلب آزمایشی ${width}`;

  // مجله: پیش‌نویس با کاور، بعد انتشار
  await page.getByRole("button", { name: "افزودن مطلب" }).click();
  await dialog.getByLabel("عنوان", { exact: true }).fill(title);
  await dialog.getByLabel("متن", { exact: true }).fill("متن آزمایشی مطلب");
  await dialog.locator('input[type="file"][accept^="image"]').setInputFiles(FIXTURE_PNG);
  await dialog.locator(".adm-image img").first().waitFor({ timeout: 15_000 });
  assert.equal(await dialog.getByRole("switch", { name: "منتشر شود" }).getAttribute("aria-checked"), "false", `${label}: new post starts as draft`);
  await expectNoHorizontalScroll(page, `${label} post form`);
  await dialog.getByRole("button", { name: "ذخیره", exact: true }).click();
  await expectToast(page, "ذخیره شد");
  await visible(page, title).click();
  await dialog.getByRole("switch", { name: "منتشر شود" }).click();
  await dialog.getByRole("button", { name: "ذخیره", exact: true }).click();
  await expectToast(page, "ذخیره شد");

  // سؤالات
  await page.getByRole("tab", { name: "سؤالات متداول" }).click();
  await visible(page, "چگونه سفارشم را پیگیری کنم؟").click();
  await dialog.getByLabel("جواب").fill(`جواب تازه ${width}`);
  await dialog.getByRole("button", { name: "ذخیره", exact: true }).click();
  await expectToast(page, "ذخیره شد");

  // آمار
  await page.getByRole("tab", { name: "آمار صفحه‌ی اصلی" }).click();
  await page.getByLabel("عدد ردیف ۱").fill("13");
  await page.getByRole("button", { name: "ذخیره‌ی آمار" }).click();
  await expectToast(page, "ذخیره شد");
  await expectNoHorizontalScroll(page, label);
};

const settingsCheck: Check = async (page, width, { base }) => {
  const label = `/admin?s=settings@${width}`;
  assert.equal(await panelTitle(page), "تنظیمات فروشگاه", label);
  const phone = `021-3333-${width}`;
  await page.getByLabel("شماره تماس").fill(phone);
  await page.getByRole("button", { name: "ذخیره‌ی اطلاعات" }).click();
  await expectToast(page, "ذخیره شد");

  // حالت تعمیر با تأیید → بنر؛ خاموش → بنر می‌رود
  await page.getByRole("switch", { name: "حالت تعمیر (فروشگاه بسته)" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "روشن شود" }).click();
  await page.locator(".adm-maintenance-banner").waitFor({ timeout: 15_000 });
  await page.getByRole("switch", { name: "حالت تعمیر (فروشگاه بسته)" }).click();
  await page.locator(".adm-maintenance-banner").waitFor({ state: "detached", timeout: 15_000 });
  await expectNoHorizontalScroll(page, label);

  /* مالیات: پیش‌نمایش زنده، ذخیره، و برگرداندن (بقیه‌ی تست‌ها با مالیات خاموش‌اند) */
  const taxSwitch = page.getByRole("switch", { name: "مالیات به فاکتور اضافه شود" });
  await taxSwitch.click();
  await page.getByLabel("درصد", { exact: true }).fill("۹");
  await page.getByText("برای ۱٬۰۰۰٬۰۰۰ تومان کالا: ۹۰٬۰۰۰ تومان").waitFor();
  await page.getByRole("button", { name: "ذخیره‌ی مالیات" }).click();
  await expectToast(page, "ذخیره شد");
  await taxSwitch.click();
  await page.getByRole("button", { name: "ذخیره‌ی مالیات" }).click();
  await expectToast(page, "ذخیره شد");
  await page.getByText("خاموش است").waitFor();

  await page.getByLabel("دست‌کم تعداد سفارش پرداخت‌شده").fill("3");
  await page.getByRole("button", { name: "ذخیره‌ی قاعده" }).click();
  await expectToast(page, "ذخیره شد");

  await page.goto(`${base}/admin?s=dashboard`, { waitUntil: "domcontentloaded" });
  await page.getByText("اطلاعات فروشگاه", { exact: true }).click({ timeout: 30_000 });
  await visible(page, phone).waitFor({ timeout: 30_000 });
};

const securityCheck: Check = async (page, width) => {
  const label = `/admin?s=security@${width}`;
  assert.equal(await panelTitle(page), "ورود و OTP", label);
  await page.getByRole("heading", { name: "آخرین ورودها" }).waitFor();
  const blocked = width === 390 ? "09129990390" : "09129991280";
  await page.getByLabel("افزودن شماره").fill(blocked);
  await page.getByRole("button", { name: "افزودن", exact: true }).click();
  await expectToast(page, "ذخیره شد");
  await page.getByRole("button", { name: `حذف ${blocked}` }).click();
  await expectToast(page, "ذخیره شد");
  await page.getByLabel("حداکثر تلاش برای هر کد").fill("5");
  await page.getByRole("button", { name: "ذخیره‌ی محدودیت‌ها" }).click();
  await expectToast(page, "ذخیره شد");
  await expectNoHorizontalScroll(page, label);
};

/** یک دکمه‌ی پایین Sheet یا داخل آن */
const sheetButton = (page: Page, name: string | RegExp) => page.getByRole("dialog").getByRole("button", { name, exact: typeof name === "string" });

const ordersCheck: Check = async (page, width) => {
  const label = `/admin?s=orders@${width}`;
  const fx = salesFixture[width];
  assert.equal(await panelTitle(page), "سفارش‌ها", label);
  await page.getByLabel("جستجوی سفارش").fill(fx.customerPhone);
  await visible(page, fx.online).waitFor();
  await expectNoHorizontalScroll(page, `${label} list`);

  /* آنلاینِ پرداخت‌نشده: اول «پرداخت شد»، بعد تأیید ← ارسال با کد رهگیری (بسته‌بندی حذف شده) */
  await visible(page, fx.online).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("اقلام").waitFor();
  await expectNoHorizontalScroll(page, `${label} sheet`);
  await sheetButton(page, "ثبت «پرداخت شد»").click();
  await page.getByLabel("روش یا توضیح").fill("کارت به کارت");
  await page.getByRole("dialog").last().getByRole("button", { name: "پرداخت شد", exact: true }).click();
  await expectToast(page, "پرداخت ثبت شد");
  await sheetButton(page, "تأیید سفارش").click();
  await expectToast(page, /تأیید شد/);
  assert.equal(await sheetButton(page, /بسته‌بندی/).count(), 0, `${label}: no packing step`);
  await sheetButton(page, "ثبت ارسال").click();
  await expectToast(page, "کد رهگیری مرسوله را وارد کنید");
  await page.getByLabel("کد رهگیری مرسوله").fill(`PT-${width}`);
  await sheetButton(page, "ثبت ارسال").click();
  await expectToast(page, /ارسال شد/);
  await dialog.getByText(`PT-${width}`).first().waitFor();
  await page.keyboard.press("Escape");

  /* حضوری با پرداخت در محل: لغو */
  await visible(page, fx.pickup).click();
  await sheetButton(page, "لغو سفارش").click();
  await page.getByRole("dialog").last().getByRole("button", { name: "لغو سفارش", exact: true }).click();
  await expectToast(page, "سفارش لغو شد");
  await expectNoHorizontalScroll(page, label);
};

const paymentsCheck: Check = async (page, width) => {
  const label = `/admin?s=payments@${width}`;
  assert.equal(await panelTitle(page), "پرداخت‌ها", label);
  await page.getByRole("tab", { name: "در انتظار" }).click();
  await page.getByRole("tab", { name: "همه" }).click();
  await expectNoHorizontalScroll(page, label);
};

const walletCheck: Check = async (page, width) => {
  const label = `/admin?s=wallet@${width}`;
  assert.equal(await panelTitle(page), "کیف پول مشتریان", label);
  const phone = salesFixture[width].customerPhone;
  await page.getByLabel("موبایل مشتری").fill(phone);
  await page.getByLabel("مبلغ (تومان)").fill("۵۰.۰۰۰");
  await page.getByLabel("دلیل", { exact: true }).fill(`هدیه ${width}`);
  await page.getByRole("button", { name: "ثبت", exact: true }).click();
  await expectToast(page, "موجودی به‌روز شد");
  await visible(page, `هدیه ${width}`).waitFor();
  await page.getByLabel("موبایل", { exact: true }).fill(phone);
  await page.getByRole("button", { name: "بررسی", exact: true }).click();
  await visible(page, /سالم است/).waitFor();
  await page.getByLabel(/اعتبار هدیه بعد از تحویل/).fill("50");
  await page.getByRole("button", { name: "ذخیره‌ی تنظیمات" }).click();
  await expectToast(page, /۰ تا ۳۰/);
  await page.getByLabel(/اعتبار هدیه بعد از تحویل/).fill("2");
  await page.getByRole("button", { name: "ذخیره‌ی تنظیمات" }).click();
  await expectToast(page, "تنظیمات ذخیره شد");
  await expectNoHorizontalScroll(page, label);
};

const couponsCheck: Check = async (page, width) => {
  const label = `/admin?s=coupons@${width}`;
  assert.equal(await panelTitle(page), "تخفیف‌ها", label);
  const code = `SPRING${width}`;
  await page.getByRole("button", { name: "کد تازه" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("کد", { exact: true }).fill("ab");
  await dialog.getByRole("button", { name: "ذخیره" }).click();
  await dialog.getByText(/حداقل ۴/).waitFor();
  await dialog.getByLabel("کد", { exact: true }).fill(code);
  await dialog.getByLabel("درصد تخفیف").fill("۱۵");
  await dialog.getByLabel("سقف استفاده‌ی کل").fill("100");
  /* فقط روی یک کالای مشخص */
  await dialog.getByLabel("کالاهای مشخص").fill("سوزن");
  await dialog.getByRole("list", { name: "نتیجه‌ها" }).getByRole("button", { name: /سوزن DBx1/ }).first().click();
  await dialog.getByRole("button", { name: /^برداشتن سوزن DBx1/ }).waitFor();
  await expectNoHorizontalScroll(page, `${label} form`);
  await dialog.getByRole("button", { name: "ذخیره" }).click();
  await expectToast(page, "ذخیره شد");
  await visible(page, /فقط ۱ کالا/).waitFor();
  await visible(page, code).click();
  await page.getByRole("dialog").getByRole("button", { name: "حذف" }).click();
  await page.getByRole("dialog").last().getByRole("button", { name: "حذف", exact: true }).click();
  await expectToast(page, "حذف شد");
  await expectNoHorizontalScroll(page, label);
};

const shippingCheck: Check = async (page, width) => {
  const label = `/admin?s=shipping@${width}`;
  assert.equal(await panelTitle(page), "ارسال", label);
  const fee = page.getByLabel("هزینه (تومان)").nth(1);
  await fee.fill(width === 390 ? "۹۵.۰۰۰" : "95000");
  await page.getByText("۹۵٬۰۰۰ تومان").first().waitFor();
  await page.getByRole("button", { name: "ذخیره‌ی روش‌های ارسال" }).click();
  await expectToast(page, "ذخیره شد");
  assert.equal(await page.getByLabel("هزینه (تومان)").nth(1).inputValue(), "95000", `${label}: saved fee`);
  await page.getByRole("button", { name: "روش ارسال تازه" }).click();
  await page.getByRole("button", { name: "ذخیره‌ی روش‌های ارسال" }).click();
  await expectToast(page, /عنوان روش ارسال/);
  await expectNoHorizontalScroll(page, label);
};

/** مشتری با درخواست عمده و یک درخواست قطعه، برای هر عرض */
async function seedRequests(width: number) {
  await seedSales(width);
  const H = await import("../../lib/sales/http");
  const R = await import("../../lib/sales/requests");
  const { User } = await import("../../models/User");
  const phone = width === 390 ? "09136660390" : "09136661280";
  const u = await User.findOneAndUpdate({ phone }, { $set: { name: `کارگاه‌دار ${width}`, wholesaleRequest: { status: "none" }, customerType: "retail" } }, { upsert: true, returnDocument: "after" });
  const c = await H.customerFromSession({ user: { id: String(u._id) } });
  await R.requestWholesale(c, { shopName: `تولیدی ${width}`, city: "تهران" });
}

async function seedPartRequest(width: number) {
  await (await import("../../lib/mongodb")).dbConnect();
  const H = await import("../../lib/sales/http");
  const R = await import("../../lib/sales/requests");
  const { User } = await import("../../models/User");
  const phone = width === 390 ? "09137770390" : "09137771280";
  const u = await User.findOneAndUpdate({ phone }, { $set: { name: `خیاط ${width}` } }, { upsert: true, returnDocument: "after" });
  const c = await H.customerFromSession({ user: { id: String(u._id) } });
  await R.createPartRequest(c, { machine: "JUKI DDL-8700", description: `دندانه‌ی سه‌میلی ${width}`, images: [] });
}

async function seedInventory(width: number) {
  await (await import("../../lib/mongodb")).dbConnect();
  await (await import("../../lib/seed")).ensureSeeded();
  const { Product } = await import("../../models/Product");
  /* هر عرض محصول خودش را دارد تا دو اجرا روی هم اثر نگذارند */
  const id = width === 390 ? "sh-bob-25" : "sh-gear-ddl";
  await Product.updateOne({ id }, { $set: { stock: 2, reserved: 0, minStock: 5, incoming: 0, location: { shelf: "B", level: "2", drawer: "" } } });
}

const inventoryCheck: Check = async (page, width) => {
  const label = `/admin?s=inventory@${width}`;
  assert.equal(await panelTitle(page), "انبار", label);
  const dialog = page.getByRole("dialog");
  const name = width === 390 ? "ماسوره فلزی ۲۵ عددی" : "چرخ‌دنده اصلی راسته‌دوز";
  await visible(page, "رو به اتمام").waitFor();
  await page.locator(".adm-datalist").getByText(name).filter({ visible: true }).first().click();
  await dialog.getByRole("radio", { name: "خروج" }).click();
  await dialog.getByLabel("تعداد خروجی").fill("1");
  await dialog.getByRole("button", { name: "ثبت خروج" }).click();
  await dialog.getByText("دلیل خروج را بنویسید", { exact: false }).waitFor();
  await dialog.getByRole("radio", { name: "ورود کالا" }).click();
  await dialog.getByLabel("تعداد ورودی").fill("۱۰");
  await dialog.getByText("موجودی بعد از ثبت: ۱۲").waitFor();
  await dialog.getByRole("button", { name: "ثبت ورود کالا" }).click();
  await expectToast(page, "ورود کالا ثبت شد — موجودی ۱۲");
  await dialog.locator(".adm-delta.pos", { hasText: "۱۰" }).filter({ visible: true }).first().waitFor();
  await expectNoHorizontalScroll(page, `${label} sheet`);
  await dialog.getByRole("button", { name: "بستن" }).last().click();
  /* دیگر رو به اتمام نیست */
  await page.getByRole("tab", { name: /ورود و خروج/ }).click();
  await visible(page, "ورود کالا").waitFor();
  await expectNoHorizontalScroll(page, label);
};

const labelsCheck: Check = async (page, width) => {
  const label = `/admin/labels@${width}`;
  await page.getByRole("heading", { name: "برچسب انبار" }).waitFor();
  await page.locator(".lbl-bar rect").first().waitFor({ timeout: 15_000 });
  await page.locator(".lbl-qr svg").first().waitFor({ timeout: 15_000 });
  await page.getByLabel("تعداد از هر کالا").selectOption("3");
  assert.equal(await page.locator(".lbl").count(), 3, `${label}: copies`);
  await expectNoHorizontalScroll(page, label);
};

const customersCheck: Check = async (page, width) => {
  const label = `/admin?s=customers@${width}`;
  assert.equal(await panelTitle(page), "مشتریان", label);
  await page.getByRole("tab", { name: /درخواست عمده/ }).click();
  await visible(page, `کارگاه‌دار ${width}`).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText(`تولیدی ${width}`).first().waitFor();
  await expectNoHorizontalScroll(page, `${label} sheet`);
  await dialog.getByRole("radio", { name: "عمده" }).click();
  await dialog.getByLabel("درصد تخفیف عمده").fill("60");
  await dialog.getByRole("button", { name: "ذخیره‌ی گروه" }).click();
  await dialog.getByText(/۰ تا ۵۰/).first().waitFor();
  await dialog.getByLabel("درصد تخفیف عمده").fill("12");
  await dialog.getByRole("button", { name: "ذخیره‌ی گروه" }).click();
  await expectToast(page, "گروه مشتری ذخیره شد");
  await dialog.getByText("عمده — ۱۲٪ تخفیف").waitFor();
  await page.keyboard.press("Escape");
  await expectNoHorizontalScroll(page, label);
};

const partRequestsCheck: Check = async (page, width) => {
  const label = `/admin?s=part-requests@${width}`;
  assert.equal(await panelTitle(page), "درخواست قطعه", label);
  await visible(page, `دندانه‌ی سه‌میلی ${width}`).click();
  const dialog = page.getByRole("dialog");
  /* بررسی → مسئول خودکار */
  await dialog.getByLabel("وضعیت تازه").selectOption("reviewing");
  await dialog.getByRole("button", { name: "ثبت «در حال بررسی»" }).click();
  await expectToast(page, "وضعیت: در حال بررسی");
  assert.equal(await dialog.getByLabel("مسئول", { exact: true }).inputValue(), "09120004444", `${label}: first step assigns me`);
  /* اعلام قیمت بی پیام → خطا؛ با پیام → پیامک */
  await dialog.getByLabel("وضعیت تازه").selectOption("quoted");
  await dialog.getByRole("button", { name: "ثبت «قیمت اعلام شد»" }).click();
  await dialog.locator(".adm-form-error").waitFor();
  assert.match(await dialog.locator(".adm-form-error").innerText(), /پیام به مشتری/, `${label}: quote needs a message`);
  await dialog.getByLabel("پیام به مشتری").fill("موجود است؛ کد DT-3");
  await dialog.getByLabel(/قیمت اعلام‌شده/).fill("120000");
  await dialog.getByText("۱۲۰٬۰۰۰ تومان").first().waitFor();
  await dialog.getByRole("button", { name: "ثبت «قیمت اعلام شد»" }).click();
  await expectToast(page, "قیمت اعلام شد و پیامک رفت");
  /* خلاصه‌ی واتساپ در خط زمانی */
  await dialog.getByRole("radio", { name: "خلاصه‌ی واتساپ" }).click();
  await dialog.getByLabel("متن", { exact: true }).fill(`عکس پلاک را فرستاد ${width}`);
  await dialog.getByRole("button", { name: "ثبت در خط زمانی" }).click();
  await expectToast(page, "ثبت شد");
  await dialog.getByText(`عکس پلاک را فرستاد ${width}`).waitFor();
  assert.match(String(await dialog.getByRole("link", { name: "پیام در واتساپ" }).getAttribute("href")), /^https:\/\/wa\.me\/98913777/, `${label}: wa.me link`);
  await expectNoHorizontalScroll(page, `${label} sheet`);
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: /قیمت اعلام شد/ }).click();
  await visible(page, `دندانه‌ی سه‌میلی ${width}`).waitFor();

  /* ثبت دستی از واتساپ */
  await page.getByRole("button", { name: "ثبت از واتساپ یا تلفن" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("موبایل مشتری").fill(width === 390 ? "09351110390" : "09351111280");
  await form.getByLabel("چه قطعه‌ای می‌خواهد؟").fill(`ماکوی فلزی ${width}`);
  await form.getByLabel("خلاصه‌ی گفت‌وگوی واتساپ").fill("مدل چرخ را نمی‌دانست");
  await form.getByRole("button", { name: "ثبت درخواست" }).click();
  await expectToast(page, /درخواست R\d+ ثبت شد/);
  await page.getByRole("dialog").getByText("مدل چرخ را نمی‌دانست").waitFor();
  await expectNoHorizontalScroll(page, label);
};

const reportsCheck: Check = async (page, width) => {
  const label = `/admin?s=reports@${width}`;
  assert.equal(await panelTitle(page), "گزارش‌ها", label);
  await page.getByRole("heading", { name: "فروش ماهانه (تومان)" }).waitFor();
  await page.getByRole("heading", { name: "فروش به تفکیک استان" }).waitFor();
  await expectNoHorizontalScroll(page, label);
};

const insightsCheck: Check = async (page, width) => {
  const label = `/admin?s=insights@${width}`;
  assert.equal(await panelTitle(page), "شناخت مشتری", label);
  await page.getByRole("heading", { name: /در خطر/ }).waitFor();
  await expectNoHorizontalScroll(page, label);
};

async function seedDashboard(width: number) {
  await seedSales(width);
  const { Order } = await import("../../models/Order");
  const { User } = await import("../../models/User");
  /* یک فروش پرداخت‌شده‌ی امروز و یک سبد رهاشده */
  await Order.updateOne({ orderNo: salesFixture[width].pickup }, { $set: { paymentStatus: "paid" } });
  const phone = width === 390 ? "09136660390" : "09136661280";
  await User.findOneAndUpdate(
    { phone },
    { $set: { name: `سبد رها ${width}`, role: "customer", cart: { lines: [{ productId: "t-belt", variantId: "", qty: 3 }], updatedAt: new Date(Date.now() - 2 * 3_600_000) } } },
    { upsert: true }
  );
}

const dashboardAlertsCheck: Check = async (page, width) => {
  const label = `/admin?s=dashboard(alerts)@${width}`;
  assert.equal(await panelTitle(page), "داشبورد", label);
  /* امروز و عملکرد مالی */
  await page.getByRole("region", { name: "امروز" }).getByText("فروش خالص امروز").waitFor();
  await page.getByRole("heading", { name: "عملکرد مالی" }).waitFor();
  await page.getByText("میانگین هر سفارش").waitFor();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/dashboard-full-${width}.png`, fullPage: true });
  await page.getByRole("tab", { name: "۷ روز" }).click();
  await page.locator(".adm-range-label").filter({ hasText: /^۷ روز —/ }).waitFor();
  await page.getByRole("list", { name: "روند فروش خالص" }).waitFor();
  await page.getByRole("tab", { name: "بازه‌ی دلخواه" }).click();
  await page.getByText("دو تاریخ را انتخاب کنید").waitFor();
  await page.getByRole("tab", { name: "امروز" }).click();
  await page.getByRole("heading", { name: "پرداخت‌های آنلاین" }).waitFor();
  await page.getByRole("radio", { name: "کم‌فروش‌ترین" }).click();
  await page.getByRole("radio", { name: "پرفروش‌ترین" }).click();
  await page.getByRole("list").filter({ hasText: "تسمه" }).first().waitFor();
  /* سبد رهاشده با راه تماس */
  await page.getByRole("button", { name: /سبد رهاشده/ }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByText(`سبد رها ${width}`).waitFor();
  assert.match(String(await sheet.getByRole("link", { name: "واتساپ" }).first().getAttribute("href")), /^https:\/\/wa\.me\/98/, `${label}: wa.me`);
  await expectNoHorizontalScroll(page, `${label} carts`);
  await page.keyboard.press("Escape");
  /* تعریف‌ها و اطلاعات فروشگاه جمع‌شده در پایین */
  await page.getByText("تعریف‌های فروش در همه‌ی پنل").click();
  await page.getByText(/فروش ناخالص منهای تخفیف/).waitFor();
  await expectNoHorizontalScroll(page, label);
  const link = page.getByRole("link", { name: /سفارش منتظر تأیید/ });
  await link.click();
  await page.waitForURL(/s=orders/);
  assert.equal(await panelTitle(page), "سفارش‌ها", `${label}: link opens orders`);
};

const teamCheck: Check = async (page, width) => {
  const label = `/admin?s=team@${width}`;
  assert.equal(await panelTitle(page), "تیم ادمین", label);
  const name = `مسئول محتوا ${width}`;
  const phone = width === 390 ? "09120001390" : "09120001280";
  const dialog = page.getByRole("dialog");

  await visible(page, "شما").waitFor();
  await page.getByRole("button", { name: "افزودن عضو" }).click();
  await dialog.getByLabel("نام", { exact: true }).fill(name);
  await dialog.getByLabel("شماره موبایل").fill(phone);
  await dialog.getByLabel("نقش").selectOption({ label: "مسئول محتوا" });
  await expectNoHorizontalScroll(page, `${label} form`);
  await dialog.getByRole("button", { name: "ذخیره", exact: true }).click();
  await expectToast(page, "ذخیره شد");
  await visible(page, name).waitFor();

  await page.getByRole("button", { name: `تعلیق ${name}` }).filter({ visible: true }).first().click();
  await expectToast(page, "ذخیره شد");
  await page.getByRole("button", { name: `فعال‌سازی ${name}` }).filter({ visible: true }).first().click();
  await expectToast(page, "ذخیره شد");
  await page.getByRole("button", { name: `حذف ${name} از تیم` }).filter({ visible: true }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "حذف از تیم" }).click();
  await expectToast(page, "حذف شد");
  for (let i = 0; i < 40 && (await page.getByText(name).filter({ visible: true }).count()); i++) await page.waitForTimeout(250);
  assert.equal(await page.getByText(name).filter({ visible: true }).count(), 0, `${label}: removed member gone`);
  const ownRowButtons = page.locator('tr:has(.adm-badge:text("شما")) button, li.adm-card-row:has(.adm-badge:text("شما")) button');
  assert.equal(await ownRowButtons.filter({ visible: true }).count(), 0, `${label}: own row has no actions`);
  await expectNoHorizontalScroll(page, label);
};

/** منو فقط بخش‌های ساخته‌شده‌ای را نشان می‌دهد که نقش به آن‌ها دسترسی دارد */
const menuFor =
  (expected: string[]): Check =>
  async (page, width) => {
    await panelTitle(page);
    const items = (await page.locator(".adm-nav-btn").allTextContents()).map((t) => t.trim());
    assert.deepEqual(items, expected, `menu@${width}`);
  };

const OWNER_MENU = ["داشبورد", "سفارش‌ها", "پرداخت‌ها", "کیف پول مشتریان", "تخفیف‌ها", "محصولات", "دسته‌بندی‌ها", "برندها", "مدل‌های چرخ", "انبار", "مشتریان", "شناخت مشتری", "تیم ادمین", "تأیید تغییرات", "فعالیت کارکنان", "ارسال", "درخواست قطعه", "محتوای سایت", "ورود و OTP", "تنظیمات فروشگاه", "گزارش‌ها", "پشتیبان‌گیری"];
const CATALOG_MENU = ["داشبورد", "محصولات", "دسته‌بندی‌ها", "برندها", "مدل‌های چرخ", "انبار", "محتوای سایت", "گزارش‌ها"];

/** ردیف جدول با کیبورد باز می‌شود؛ پاسخ کندِ جستجوی قبلی روی نتیجه‌ی تازه نمی‌نشیند */
const listBehaviourCheck: Check = async (page, width) => {
  const label = `/admin?s=products(list)@${width}`;
  assert.equal(await panelTitle(page), "محصولات", label);
  await page.locator(".adm-result-count").waitFor();

  // پاسخ جستجوی «SLOW» را ۲ ثانیه نگه می‌داریم؛ در این فاصله جستجوی تازه‌تر انجام می‌شود
  await page.route(/\/api\/admin\/products\?.*q=SLOW/, async (route) => {
    await new Promise((r) => setTimeout(r, 2000));
    await route.continue();
  });
  const search = page.getByLabel("جستجوی محصول");
  await search.fill("SLOW");
  await page.waitForTimeout(500);
  await search.fill("PIN-SC");
  await page.locator(".adm-result-count").filter({ hasText: "۱ محصول" }).waitFor();
  await page.waitForTimeout(2500);
  assert.equal((await page.locator(".adm-result-count").textContent())?.trim(), "۱ محصول", `${label}: stale response replaced newer results`);

  if (width >= 768) {
    await page.locator("tr.clickable").first().focus();
    await page.keyboard.press("Enter");
    await page.getByRole("dialog", { name: "ویرایش محصول" }).waitFor({ timeout: 10_000 });
  }
};

export const ADMIN_PAGES: PageCase[] = [
  { path: "/admin?s=products&t=list", session: owner, check: listBehaviourCheck },
  { path: "/admin?s=dashboard&menu=owner", session: owner, check: menuFor(OWNER_MENU) },
  { path: "/admin?s=dashboard&menu=catalog", session: () => sessionFor("content", "09120006666"), check: menuFor(CATALOG_MENU) },
  { path: "/admin?s=dashboard", session: owner, check: drawerFocusCheck },
  { path: "/admin?s=nonsense", session: owner, check: unknownSectionCheck },
  { path: "/admin?s=categories", session: owner, check: categoriesCheck, ignoreConsole: [/status of 409/] },
  { path: "/admin?s=brands", session: owner, check: brandsCheck },
  { path: "/admin?s=machines", session: owner, check: machinesCheck },
  { path: "/admin?s=products", session: owner, check: productsCheck, ignoreConsole: [/status of 409/] },
  { path: "/admin?s=products&t=csv", session: owner, check: csvCheck, ignoreConsole: [/status of 400/] },
  { path: "/admin?s=backup", session: owner, check: backupCheck },
  { path: "/admin?s=activity", session: owner, check: activityCheck },
  { path: "/admin?s=content", session: owner, check: contentCheck },
  { path: "/admin?s=settings", session: owner, check: settingsCheck },
  { path: "/admin?s=security", session: owner, check: securityCheck },
  { path: "/admin?s=team", session: owner, check: teamCheck },
  { path: "/admin?s=orders", session: owner, setup: seedSales, check: ordersCheck, ignoreConsole: [/status of 400/] },
  { path: "/admin?s=payments", session: owner, check: paymentsCheck },
  { path: "/admin?s=inventory", session: () => sessionFor("warehouse", "09120005555"), setup: seedInventory, check: inventoryCheck, ignoreConsole: [/status of 400/] },
  { path: "/admin/labels?ids=sh-bob-25", session: owner, setup: seedInventory, check: labelsCheck },
  { path: "/admin?s=customers", session: owner, setup: seedRequests, check: customersCheck, ignoreConsole: [/status of 400/] },
  { path: "/admin?s=part-requests", session: owner, setup: seedPartRequest, check: partRequestsCheck, ignoreConsole: [/status of 400/] },
  { path: "/admin?s=reports", session: owner, setup: seedSales, check: reportsCheck },
  { path: "/admin?s=insights", session: owner, check: insightsCheck },
  { path: "/admin?s=dashboard&t=alerts", session: owner, setup: seedDashboard, check: dashboardAlertsCheck },
  { path: "/admin?s=coupons", session: owner, check: couponsCheck, ignoreConsole: [/status of 400/] },
  { path: "/admin?s=shipping", session: owner, check: shippingCheck, ignoreConsole: [/status of 400/] },
  { path: "/admin?s=wallet", session: owner, check: walletCheck, ignoreConsole: [/status of 400/] },
];
