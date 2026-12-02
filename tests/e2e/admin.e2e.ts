/* صفحه‌ها و جریان‌های پنل ادمین برای تست مرورگر (با نشست owner) */
import assert from "node:assert/strict";
import path from "node:path";
import type { Page } from "playwright";
import { expectNoHorizontalScroll, inViewport, sessionFor, type Check, type PageCase } from "./harness";

const owner = () => sessionFor("owner", "09120004444");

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
  await dialog.getByLabel("برند").selectOption({ label: "SIRUBA" });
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

export const ADMIN_PAGES: PageCase[] = [
  { path: "/admin?s=dashboard", session: owner, check: drawerFocusCheck },
  { path: "/admin?s=nonsense", session: owner, check: unknownSectionCheck },
  { path: "/admin?s=categories", session: owner, check: categoriesCheck, ignoreConsole: [/status of 409/] },
  { path: "/admin?s=brands", session: owner, check: brandsCheck },
  { path: "/admin?s=machines", session: owner, check: machinesCheck },
];
