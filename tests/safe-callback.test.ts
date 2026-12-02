import { test } from "node:test";
import assert from "node:assert/strict";
import { safeCallback } from "../lib/safe-callback";

test("keeps internal paths", () => {
  assert.equal(safeCallback("/admin"), "/admin");
  assert.equal(safeCallback("/admin?x=1"), "/admin?x=1");
});
test("refuses external or protocol-relative targets", () => {
  for (const bad of [undefined, null, "", "https://evil.example", "//evil.example", "/\\evil.example", "admin"]) {
    assert.equal(safeCallback(bad), "/", String(bad));
  }
});

test("refuses paths that browsers turn into another origin", () => {
  for (const bad of ["/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "/ /evil.example".replace(" ", "\t")]) {
    assert.equal(safeCallback(bad), "/", JSON.stringify(bad));
  }
});
test("a repeated query param (array) does not throw", () => {
  assert.equal(safeCallback(["/a", "/b"] as unknown as string), "/");
});
test("an absolute URL on the site's own origin is reduced to its path", () => {
  process.env.NEXTAUTH_URL = "https://nooraco.ir";
  assert.equal(safeCallback("https://nooraco.ir/admin?x=1"), "/admin?x=1");
  assert.equal(safeCallback("https://evil.example/admin"), "/");
});
