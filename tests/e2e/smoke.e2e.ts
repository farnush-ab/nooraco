/* صفحه‌های سایت برای تست مرورگر — اجرا با `npm run test:e2e` (tests/e2e/run.ts) */
import assert from "node:assert/strict";
import { expectNoHorizontalScroll, expectTouchTarget, inViewport, sessionFor, type Check, type PageCase } from "./harness";

/* ---------- صفحات ---------- */

const loginCheck: Check = async (page, width, { serverLog }) => {
  const label = `/login@${width}`;
  const phone = page.locator('input[name="phone"]');
  assert.equal(await phone.getAttribute("inputmode"), "tel", `${label}: phone inputmode`);
  await expectTouchTarget(page, 'button[type="submit"]', label);

  // جریان کامل: درخواست کد → وارد کردن کد (ارقام فارسی) → بازگشت به callbackUrl
  const number = width === 390 ? "09121230390" : "09121231280";
  await phone.fill(number.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]));
  await page.locator('button[type="submit"]').click();
  const code = page.locator('input[name="code"]');
  await code.waitFor({ timeout: 30_000 });
  assert.equal(await code.getAttribute("inputmode"), "numeric", `${label}: code inputmode`);
  assert.equal(await code.getAttribute("autocomplete"), "one-time-code", `${label}: code autocomplete`);
  await expectNoHorizontalScroll(page, `${label} step2`);

  let otp = "";
  for (let i = 0; i < 40 && !otp; i++) {
    otp = serverLog().match(new RegExp(`${number} → (\\d{6})`))?.[1] || "";
    if (!otp) await page.waitForTimeout(250);
  }
  assert.ok(otp, `${label}: otp not found in server log`);
  await code.fill(otp);
  await page.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });
};


const adminCheck: Check = async (page, width, { base }) => {
  const label = `/admin@${width}`;
  await page.locator(".adm-stat-card").first().waitFor({ timeout: 30_000 });
  const products = page.locator('.adm-stat-card[data-stat="products"] .adm-stat-value');
  assert.equal((await products.textContent())?.trim(), "۴", `${label}: products count`);
  await expectNoHorizontalScroll(page, label);
  if (width < 1024) {
    assert.equal(await inViewport(page, ".adm-sidebar"), false, `${label}: sidebar should start closed`);
    await expectTouchTarget(page, ".adm-menu-toggle", label);
    await page.locator(".adm-menu-toggle").click();
    await page.waitForTimeout(400);
    assert.equal(await inViewport(page, ".adm-sidebar"), true, `${label}: sidebar should open`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    assert.equal(await inViewport(page, ".adm-sidebar"), false, `${label}: Esc should close sidebar`);
  } else {
    assert.equal(await inViewport(page, ".adm-sidebar"), true, `${label}: sidebar visible on desktop`);
    assert.equal(await page.locator(".adm-menu-toggle").isVisible(), false, `${label}: no menu toggle on desktop`);
  }

  // بدون نشست → صفحه‌ی ورود؛ با نشست مشتری → صفحه‌ی اصلی
  const ctx = page.context();
  await ctx.clearCookies();
  await page.goto(`${base}/admin`, { waitUntil: "domcontentloaded" });
  assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, "/login?callbackUrl=%2Fadmin", `${label}: anonymous redirect`);
  await ctx.addCookies([{ name: "next-auth.session-token", value: await sessionFor("customer", "09120005555"), url: base }]);
  await page.goto(`${base}/admin`, { waitUntil: "domcontentloaded" });
  assert.equal(new URL(page.url()).pathname, "/", `${label}: customer redirect`);
};

/** قطع شبکه هنگام بررسی کد → پیام خطا، نه سکوت */
const loginNetworkCheck: Check = async (page, width, { serverLog }) => {
  const label = `/login(offline)@${width}`;
  const number = width === 390 ? "09121240390" : "09121241280";
  await page.locator('input[name="phone"]').fill(number);
  await page.locator('button[type="submit"]').click();
  const code = page.locator('input[name="code"]');
  await code.waitFor({ timeout: 30_000 });
  let otp = "";
  for (let i = 0; i < 40 && !otp; i++) {
    otp = serverLog().match(new RegExp(`${number} → (\\d{6})`))?.[1] || "";
    if (!otp) await page.waitForTimeout(250);
  }
  assert.ok(otp, `${label}: otp not found`);
  await page.route("**/api/auth/callback/**", (r) => r.abort());
  await code.fill(otp);
  await page.getByRole("alert").filter({ hasText: "ارتباط با سرور برقرار نشد" }).waitFor({ timeout: 10_000 });
};

/** متن قابل‌دیدن */
const shown = (page: import("playwright").Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();

const shopCheck: Check = async (page, width) => {
  const label = `/shop@${width}`;
  await page.getByRole("heading", { name: "فروشگاه قطعات" }).waitFor();
  await page.getByLabel("جستجو", { exact: true }).fill("DBX1");
  await page.getByRole("button", { name: "جستجو", exact: true }).click();
  await page.waitForURL(/q=DBX1/);
  await shown(page, /کالا برای «DBX1»/).waitFor();
  /* فیلتر: موبایل در «فیلترها»؛ دسکتاپ کنار */
  if (width < 1024) await page.getByText("فیلترها").first().click();
  await page.locator("select[name=brand]").filter({ visible: true }).selectOption("pin");
  await page.getByRole("button", { name: "اعمال فیلتر" }).filter({ visible: true }).click();
  await page.waitForURL(/brand=pin/);
  await page.goto(page.url().replace(/\?.*$/, "?category=needles"));
  const add = page.getByRole("button", { name: /^افزودن .* به سبد$/ }).first();
  if (await add.count()) {
    await add.click();
    await shown(page, "افزوده شد").waitFor();
    await page.getByRole("link", { name: /سبد خرید، ۱ کالا/ }).first().waitFor();
  }
  await expectNoHorizontalScroll(page, label);
};

const productCheck: Check = async (page, width) => {
  const label = `/product@${width}`;
  await page.getByRole("heading", { level: 1 }).waitFor();
  await shown(page, /کد قطعه/).waitFor();
  const sizes = page.locator("fieldset button[aria-pressed]");
  if (await sizes.count()) await sizes.first().click();
  await page.getByRole("button", { name: "افزودن به سبد" }).click();
  await shown(page, "به سبد افزوده شد").waitFor();
  await shown(page, /در سبد شماست/).waitFor();
  await expectNoHorizontalScroll(page, label);
};

/** قطعه‌یاب: یک قطعه‌ی تأییدشده و یک تأییدنشده برای پایلوت JACK A5-AMH */
async function seedFinder() {
  await (await import("../../lib/mongodb")).dbConnect();
  await (await import("../../lib/seed")).ensureSeeded();
  const { Product } = await import("../../models/Product");
  await Product.updateOne({ id: "pin-dbx1-100" }, { $set: { compatibleMachines: ["jack-a5-amh"], compatStatus: "verified", partNumber: "DBX1-100", country: "ژاپن", usage: "دوخت پارچه‌ی متوسط", stock: 4, minStock: 5 } });
  /* سازگاری پیش‌نویس روی سایت دیده نمی‌شود */
  await Product.updateOne({ id: { $ne: "pin-dbx1-100" } }, { $set: { compatibleMachines: ["jack-a5-amh"], compatStatus: "draft" } });
}

const finderCheck: Check = async (page, width) => {
  const label = `/finder@${width}`;
  await page.getByRole("heading", { level: 1, name: "قطعه‌ی چرخ‌تان را پیدا کنید" }).waitFor();
  await page.getByRole("link", { name: /JACK/ }).first().click();
  await page.waitForURL(/brand=jack/);
  await page.getByRole("link", { name: /A5-AMH/ }).first().click();
  await page.waitForURL(/model=jack-a5-amh/);
  /* فقط یک دسته قطعه‌ی تأییدشده دارد → قدم «نوع قطعه» پرسیده نمی‌شود و نتیجه مستقیم می‌آید */
  await shown(page, /۱ قطعه برای/).waitFor();
  assert.equal(await page.locator("#results article").count(), 1, `${label}: only the verified part`);
  await shown(page, "سازگاری تأییدشده‌ی کارشناس فنی").waitFor();
  /* جستجوی مستقیم کد مدل، با فاصله و حروف کوچک */
  await page.goto(page.url().replace(/\/finder.*$/, "/finder?q=a5 amh"));
  await page.getByRole("link", { name: /JACK A5-AMH/ }).first().waitFor();
  await page.goto(page.url().replace(/\/finder.*$/, "/finder?q=ZZZ999"));
  await page.getByRole("link", { name: "درخواست قطعه بدهید" }).waitFor();
  await expectNoHorizontalScroll(page, label);
};

const productV3Check: Check = async (page, width) => {
  const label = `/product(v3)@${width}`;
  await shown(page, "پارت‌نامبر").waitFor();
  await shown(page, /فقط ۴ عدد/).waitFor();
  await shown(page, "کاربرد").waitFor();
  await page.getByRole("link", { name: "JACK A5-AMH" }).waitFor();
  /* سقف تعداد = موجودی قابل فروش */
  const plus = page.getByRole("button", { name: "یکی بیشتر" });
  for (let i = 0; i < 5; i++) if (await plus.isEnabled()) await plus.click();
  assert.equal(await page.getByRole("textbox", { name: "تعداد" }).inputValue(), "۴", `${label}: qty capped at stock`);
  await expectNoHorizontalScroll(page, label);
};

/** سبد را مستقیم در localStorage می‌گذارد (مثل وقتی مشتری از صفحه‌ی محصول افزوده) */
async function fillCart(page: import("playwright").Page, qty = 2) {
  await page.evaluate((q) => {
    localStorage.setItem(
      "nooraco_cart",
      JSON.stringify([{ key: "pin-dbx1-100~", productId: "pin-dbx1-100", variantId: "", qty: q, name: "سوزن DBx1", sku: "PIN-DBX1-100", image: "", unitLabel: "بسته", price: 280000 }])
    );
  }, qty);
  await page.reload({ waitUntil: "domcontentloaded" });
}

const cartCheck: Check = async (page, width) => {
  const label = `/cart@${width}`;
  await shown(page, "سبد خرید خالی است.").waitFor();
  await fillCart(page);
  await shown(page, "۵۶۰٬۰۰۰ تومان").waitFor();
  await page.getByRole("button", { name: "یکی بیشتر" }).click();
  await shown(page, "۸۴۰٬۰۰۰ تومان").waitFor();
  await page.getByRole("button", { name: /^حذف / }).click();
  await shown(page, "سبد خرید خالی است.").waitFor();
  await expectNoHorizontalScroll(page, label);
};

const checkoutCheck: Check = async (page, width) => {
  const label = `/checkout@${width}`;
  await fillCart(page, 1);
  await page.getByRole("heading", { name: "تسویه" }).waitFor();
  /* تحویل حضوری + پرداخت در محل: بدون درگاه و بدون آدرس */
  await page.getByRole("radio", { name: /^تحویل حضوری از فروشگاه/ }).check();
  await page.getByRole("radio", { name: /پرداخت در محل/ }).check();
  await shown(page, /قابل پرداخت/).waitFor();
  await expectNoHorizontalScroll(page, `${label} form`);
  await page.getByRole("button", { name: "ثبت سفارش" }).click();
  await page.waitForURL(/\/account\/orders\/N\d+\?placed=1/, { timeout: 30_000 });
  await shown(page, /سفارش ثبت شد/).waitFor();
  await shown(page, "در انتظار تأیید").waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("nooraco_cart")), "[]", `${label}: cart emptied`);
  await expectNoHorizontalScroll(page, `${label} order`);
  /* خرید دوباره: همان کالاها به سبد خالی برمی‌گردند */
  await page.getByRole("button", { name: "خرید دوباره" }).click();
  await shown(page, /۱ کالا به سبد اضافه شد/).waitFor();
  assert.match(String(await page.evaluate(() => localStorage.getItem("nooraco_cart"))), /pin-dbx1-100/, `${label}: reorder filled the cart`);
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "لغو سفارش" }).click();
  await shown(page, "این سفارش لغو شد.").waitFor();
};

const accountCheck: Check = async (page, width) => {
  const label = `/account@${width}`;
  await page.getByRole("heading", { name: "حساب من" }).waitFor();
  /* همان مشتری در هر دو عرض: بار دوم درخواست از قبل در حال بررسی است */
  if (!(await page.getByLabel("نام کارگاه یا فروشگاه").count())) {
    await shown(page, /در حال بررسی است/).waitFor();
    await expectNoHorizontalScroll(page, label);
    return;
  }
  await page.getByLabel("نام کارگاه یا فروشگاه").fill(`کارگاه ${width}`);
  await page.getByLabel("شهر", { exact: true }).fill("تهران");
  await page.getByRole("button", { name: "ارسال درخواست" }).click();
  await shown(page, /در حال بررسی است/).waitFor();
  await expectNoHorizontalScroll(page, label);
};

const partsCheck: Check = async (page, width) => {
  const label = `/parts@${width}`;
  await page.getByLabel("چه قطعه‌ای لازم دارید؟").fill(`پایه‌ی دندانه‌دار ${width}`);
  await page.getByLabel("مدل چرخ (اختیاری)").fill("JUKI DDL-8700");
  await page.locator('input[type=file]').setInputFiles(require("node:path").join(__dirname, "..", "fixtures", "logo.png"));
  await page.getByRole("img", { name: "عکس قطعه" }).waitFor();
  await page.getByRole("button", { name: "ثبت درخواست" }).click();
  await shown(page, /درخواست R\d+ ثبت شد/).waitFor();
  await expectNoHorizontalScroll(page, label);
};

const customer = (n: string) => () => sessionFor("customer", n);

/** سفارش سریع: کد درست و نادرست، تعداد، افزودن یک‌جا */
const quickOrderCheck: Check = async (page, width) => {
  const label = `/quick-order@${width}`;
  await page.getByLabel(/کد قطعه یا پارت‌نامبر/).fill("pin-dbx1-100  ۳\nNOPE-9 1");
  await page.getByRole("button", { name: "بررسی کدها" }).click();
  await shown(page, /این کدها پیدا نشدند/).waitFor();
  await shown(page, "NOPE-9").waitFor();
  assert.equal(await page.getByLabel(/^تعداد سوزن DBx1/).inputValue(), "۳", `${label}: qty parsed`);
  await expectNoHorizontalScroll(page, label);
  await page.getByRole("button", { name: "افزودن ۱ کالا به سبد" }).click();
  await shown(page, /۱ کالا به سبد اضافه شد/).waitFor();
  const cart = JSON.parse(String(await page.evaluate(() => localStorage.getItem("nooraco_cart"))));
  assert.deepEqual(cart.map((l: { productId: string; qty: number }) => [l.productId, l.qty]), [["pin-dbx1-100", 3]], `${label}: cart`);
};

/** سبد عمده: ذخیره‌ی فهرست، پیش‌فاکتور و خرید دوباره از فهرست */
const cartB2bCheck: Check = async (page, width) => {
  const label = `/cart(b2b)@${width}`;
  await fillCart(page, 2);
  await shown(page, "۵۶۰٬۰۰۰ تومان").waitFor();
  await page.getByRole("button", { name: "ذخیره‌ی فهرست" }).click();
  await page.getByLabel("نام فهرست").fill(`خرید ماهانه ${width}`);
  await page.getByRole("button", { name: "ذخیره", exact: true }).click();
  await shown(page, `فهرست «خرید ماهانه ${width}» ذخیره شد.`).waitFor();
  await expectNoHorizontalScroll(page, label);

  await page.getByRole("link", { name: "پیش‌فاکتور" }).click();
  await page.waitForURL(/\/cart\/proforma/);
  await page.getByRole("heading", { name: "پیش‌فاکتور" }).waitFor();
  await page.getByRole("cell", { name: "۵۶۰٬۰۰۰" }).waitFor();
  await page.getByLabel("نام خریدار یا کارگاه").fill("کارگاه تست");
  await shown(page, /اعتبار این پیش‌فاکتور تا/).waitFor();
  await expectNoHorizontalScroll(page, `${label} proforma`);

  await page.evaluate(() => localStorage.setItem("nooraco_cart", "[]"));
  await page.goto(page.url().replace(/\/cart\/proforma.*/, "/account/lists"));
  await page.getByRole("heading", { name: "خرید دوباره" }).waitFor();
  const row = page.getByRole("listitem").filter({ hasText: `خرید ماهانه ${width}` });
  await row.getByRole("button", { name: "همه به سبد" }).click();
  await shown(page, /۱ کالا به سبد اضافه شد/).waitFor();
  await expectNoHorizontalScroll(page, `${label} lists`);
};

/** لندینگ داده را از دیتابیس می‌گیرد: کارت‌ها به محصول واقعی و دسته‌ها به فروشگاه لینک دارند */
const homeDataCheck: Check = async (page, width) => {
  const label = `/(data)@${width}`;
  assert.ok(await page.locator('a[href^="/product/"]').count(), `${label}: featured cards link to products`);
  assert.ok(await page.locator('a[href^="/shop?category="]').count(), `${label}: bento links to the shop`);
  assert.equal(await page.locator('a[href="#"]').count(), 0, `${label}: no dead links`);
  const add = page.getByRole("button", { name: /^افزودن .* به سبد$/ }).first();
  await add.scrollIntoViewIfNeeded();
  await add.click();
  await page.getByRole("link", { name: /سبد خرید، ۱ کالا/ }).first().waitFor();
};

const journalCheck: Check = async (page, width) => {
  await page.getByRole("heading", { name: "مجله‌ی نوراکو" }).waitFor();
  await page.locator('a[href^="/journal/"]').first().click();
  await page.waitForURL(/\/journal\/.+/);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await expectNoHorizontalScroll(page, `/journal@${width}`);
};

export const PAGES: PageCase[] = [
  { path: "/" },
  { path: "/?data=1", check: homeDataCheck },
  { path: "/journal", check: journalCheck },
  { path: "/shop", check: shopCheck },
  { path: "/product/pin-dbx1-100", check: productCheck },
  { path: "/finder", setup: seedFinder, check: finderCheck },
  { path: "/product/pin-dbx1-100?v3=1", setup: seedFinder, check: productV3Check },
  { path: "/cart", check: cartCheck },
  { path: "/quick-order", check: quickOrderCheck },
  { path: "/cart?b2b=1", session: customer("09124440004"), check: cartB2bCheck },
  { path: "/checkout", session: customer("09124440001"), check: checkoutCheck },
  { path: "/account", session: customer("09124440002"), check: accountCheck },
  { path: "/parts", session: customer("09124440003"), check: partsCheck },
  { path: "/parts?guest=1" },
  { path: "/login?callbackUrl=%2F", check: loginCheck },
  { path: "/login?callbackUrl=%2Faccount", check: loginNetworkCheck, ignoreConsole: [/net::ERR_FAILED/] },
  { path: "/admin", session: () => sessionFor("owner", "09120004444"), check: adminCheck },
];