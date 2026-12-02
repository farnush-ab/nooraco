import { test } from "node:test";
import assert from "node:assert/strict";
import { parseToman } from "../lib/money";
import { fieldOfError, priceHint } from "../components/admin/product-draft";

test("parseToman reads Iranian ways of writing a price", () => {
  const ok = (v: string, n: number | null) => assert.deepEqual(parseToman(v), { ok: true, value: n }, v);
  ok("", null);
  ok("250000", 250000);
  ok("۲۵۰۰۰۰", 250000);
  ok("۲۵۰.۰۰۰", 250000);
  ok("250.000", 250000);
  ok("1.250.000", 1250000);
  ok("۱٬۲۵۰٬۰۰۰", 1250000);
  ok("1,250,000", 1250000);
  ok(" ۹۰ ۰۰۰ ", 90000);
});

test("parseToman refuses decimals, negatives and text", () => {
  for (const v of ["12.5", "۱۲٫۵", "-5", "abc", "1.2.3", "25.00"]) {
    assert.equal(parseToman(v).ok, false, v);
  }
});

test("the form's price hint agrees with what the server will save", () => {
  assert.equal(priceHint("۲۵۰.۰۰۰"), "۲۵۰٬۰۰۰ تومان");
  assert.equal(priceHint("250000"), "۲۵۰٬۰۰۰ تومان");
  assert.equal(priceHint(""), "خالی = «قیمت روی تماس»");
  assert.match(priceHint("12.5") || "", /اعشار|نامعتبر/);
});

test("a variant price error points at that variant, not the main price", () => {
  const variants = [{ label: "سایز ۹۰" }, { label: "سایز ۱۰۰" }];
  assert.deepEqual(fieldOfError("قیمت «سایز ۱۰۰» نامعتبر است", variants), { field: "variantPrice", index: 1 });
  assert.deepEqual(fieldOfError("قیمت نامعتبر است", variants), { field: "price" });
  assert.deepEqual(fieldOfError("قیمت قبل از تخفیف باید از قیمت فعلی بیشتر باشد", variants), { field: "oldPrice" });
  assert.deepEqual(fieldOfError("کد قطعه تکراری است", variants), { field: "sku" });
  assert.deepEqual(fieldOfError("یک خطای دیگر", variants), { field: "" });
});
