/* ---------------------------------------------------------
   تست مرورگرِ صفحات در ۳۹۰ و ۱۲۸۰ پیکسل، روی `next dev` واقعی و یک MongoDB
   درون‌حافظه‌ای. قیدهای سراسری: بدون خطای کنسول/hydration، بدون اسکرول افقی.
   هر صفحه می‌تواند بررسی خودش را هم داشته باشد.

   اجرا:  npm run test:e2e
   --------------------------------------------------------- */
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import { chromium, type Page, type BrowserContext } from "playwright";
import { encode } from "next-auth/jwt";
import { startTestDb } from "../helpers/db";
import { User } from "../../models/User";
import { dbConnect } from "../../lib/mongodb";

const WIDTHS = [390, 1280] as const;
const SECRET = "e2e-secret";

type Check = (page: Page, width: number, ctx: { base: string; serverLog: () => string }) => Promise<void>;
interface PageCase {
  path: string;
  /** کوکی نشست برای صفحات نیازمند ورود (برنامه‌های بعد) */
  session?: () => Promise<string>;
  check?: Check;
  /** خطاهای کنسولی که این صفحه عمداً می‌سازد (مثلاً درخواستِ قطع‌شده) */
  ignoreConsole?: RegExp[];
}

/* خطاهای شبکه‌ی بیرونی در محیط بسته (مثلاً Google Fonts) خطای صفحه نیستند */
const IGNORED_CONSOLE = [/ERR_TUNNEL_CONNECTION_FAILED/, /ERR_NAME_NOT_RESOLVED/, /ERR_CONNECTION_REFUSED.*fonts/];

async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const srv = createServer();
    srv.listen(0, () => {
      const port = (srv.address() as { port: number }).port;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForServer(url: string, timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`server did not start: ${url}`);
}

async function expectNoHorizontalScroll(page: Page, label: string) {
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(sw <= iw, `${label}: horizontal scroll (${sw} > ${iw})`);
}

async function expectTouchTarget(page: Page, selector: string, label: string) {
  const box = await page.locator(selector).first().boundingBox();
  assert.ok(box, `${label}: ${selector} not visible`);
  assert.ok(box.height >= 44, `${label}: ${selector} height ${box.height} < 44`);
}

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

/** کوکی نشستِ next-auth برای کاربری با این نقش (کاربر در دیتابیس ساخته می‌شود) */
async function sessionFor(role: "owner" | "customer", phone: string): Promise<string> {
  await dbConnect();
  const u = await User.findOneAndUpdate({ phone }, { $set: { role } }, { upsert: true, new: true });
  return encode({ secret: SECRET, token: { sub: String(u._id), id: String(u._id), phone, name: "مدیر آزمایشی", role } });
}

async function inViewport(page: Page, selector: string): Promise<boolean> {
  return page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.right > 1 && r.left < window.innerWidth - 1;
  });
}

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

/* ---------- اجرا ---------- */

async function main() {
  const db = await startTestDb();
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  let log = "";
  const server: ChildProcess = spawn("npx", ["next", "dev", "-p", String(port), "-H", "127.0.0.1"], {
    env: {
      ...process.env,
      MONGODB_URI: db.uri,
      NEXTAUTH_SECRET: SECRET,
      NEXTAUTH_URL: base,
      IPPANEL_API_KEY: "",
      NODE_ENV: "development",
    },
    stdio: ["ignore", "pipe", "pipe"],
    /* گروه پروسه‌ی جدا تا next-server فرزندِ npx هم با آن بسته شود (وگرنه هر اجرا یک سرور جا می‌گذارد) */
    detached: true,
  });
  const stopServer = () => {
    try {
      if (server.pid) process.kill(-server.pid, "SIGTERM");
    } catch {
      /* already gone */
    }
  };
  process.on("exit", stopServer);
  server.stdout?.on("data", (d) => (log += String(d)));
  server.stderr?.on("data", (d) => (log += String(d)));

  const browser = await chromium.launch();
  const failures: string[] = [];
  try {
    await waitForServer(`${base}/api/catalog`);
    for (const pc of PAGES) {
      for (const width of WIDTHS) {
        const label = `${pc.path}@${width}`;
        const context: BrowserContext = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
        if (pc.session) {
          await context.addCookies([{ name: "next-auth.session-token", value: await pc.session(), url: base }]);
        }
        const page = await context.newPage();
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(String(e)));
        page.on("console", (m) => {
          if (m.type() === "error" && !IGNORED_CONSOLE.some((r) => r.test(m.text())) && !(pc.ignoreConsole || []).some((r) => r.test(m.text()))) errors.push(m.text());
        });
        try {
          const res = await page.goto(base + pc.path, { waitUntil: "domcontentloaded" });
          assert.ok(res && res.status() < 400, `${label}: HTTP ${res?.status()}`);
          await page.waitForTimeout(1500);
          await expectNoHorizontalScroll(page, label);
          /* E2E_SHOTS=<dir>: اسکرین‌شات هر صفحه برای بازبینی چشمی */
          if (process.env.E2E_SHOTS) {
            const slug = pc.path.split("?")[0].replace(/\W+/g, "-").replace(/^-|-$/g, "") || "home";
            await page.screenshot({ path: `${process.env.E2E_SHOTS}/${slug}-${width}.png` });
          }
          if (pc.check) await pc.check(page, width, { base, serverLog: () => log });
          assert.deepEqual(errors, [], `${label}: console errors`);
          console.log(`ok   ${label}`);
        } catch (err) {
          failures.push(`${label}: ${err instanceof Error ? err.message : String(err)}`);
          console.log(`FAIL ${label}`);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
    stopServer();
    await db.stop();
  }
  if (failures.length) {
    console.error("\n" + failures.join("\n"));
    process.exit(1);
  }
  console.log(`\nall ${PAGES.length * WIDTHS.length} page checks passed`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
