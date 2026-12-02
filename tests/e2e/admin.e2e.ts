/* صفحه‌ها و جریان‌های پنل ادمین برای تست مرورگر (با نشست owner) */
import assert from "node:assert/strict";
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

export const ADMIN_PAGES: PageCase[] = [
  { path: "/admin?s=dashboard", session: owner, check: drawerFocusCheck },
  { path: "/admin?s=nonsense", session: owner, check: unknownSectionCheck },
];
