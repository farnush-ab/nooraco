import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeRegex, normalizeFaText, normalizeSku, slugify } from "../lib/text";

test("normalizeFaText unifies Arabic letters and spaces", () => {
  assert.equal(normalizeFaText(" علي  كريمي "), "علی کریمی");
  assert.equal(normalizeFaText("موسى"), "موسی");
});
test("normalizeSku", () => {
  assert.equal(normalizeSku(" dbx1-۱۰۰ "), "DBX1-100");
  assert.equal(normalizeSku("pin dbx1 / 90"), "PINDBX1/90");
  assert.throws(() => normalizeSku("سوزن"), /کد قطعه/);
  assert.throws(() => normalizeSku("   "), /لازم/);
  assert.throws(() => normalizeSku("A".repeat(41)), /کد قطعه/);
});
test("slugify", () => {
  assert.equal(slugify("Folders & Feet"), "folders-feet");
  assert.equal(slugify("  JUKI  DDL-8700 "), "juki-ddl-8700");
  assert.equal(slugify("سوزن"), "");
});
test("escapeRegex", () => {
  assert.equal(new RegExp(escapeRegex("a(b+")).test("xa(b+y"), true);
});
