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
