import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, toEnDigits } from "../lib/phone";

test("normalizes Iranian mobile formats", () => {
  for (const raw of ["09121234567", "9121234567", "+989121234567", "00989121234567", "۰۹۱۲۱۲۳۴۵۶۷", "٠٩١٢١٢٣٤٥٦٧", "0912 123 4567"]) {
    assert.equal(normalizePhone(raw), "09121234567", raw);
  }
});

test("rejects non-mobile numbers", () => {
  for (const raw of ["", "02112345678", "0912123456", "091212345678", "abc"]) {
    assert.equal(normalizePhone(raw), null, raw);
  }
});

test("toEnDigits converts Persian and Arabic digits", () => {
  assert.equal(toEnDigits("۱۲۳٤٥٦"), "123456");
});
