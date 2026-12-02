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

export const PAGES: PageCase[] = [
  { path: "/" },
  { path: "/login?callbackUrl=%2F", check: loginCheck },
  { path: "/login?callbackUrl=%2Faccount", check: loginNetworkCheck, ignoreConsole: [/net::ERR_FAILED/] },
  { path: "/admin", session: () => sessionFor("owner", "09120004444"), check: adminCheck },
];