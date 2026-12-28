import { test } from "node:test";
import assert from "node:assert/strict";
import { priceCart, type PriceInput, type PricingProduct } from "../lib/sales/pricing";

const belt: PricingProduct = { id: "belt", sku: "BLT-1", name: "تسمه", unitLabel: "عدد", price: 120_000, available: true, variants: [] };
const needle: PricingProduct = {
  id: "needle",
  sku: "DBX1",
  name: "سوزن",
  unitLabel: "بسته",
  price: 50_000,
  available: true,
  variants: [
    { id: "s90", sku: "DBX1-90", label: "سایز ۹۰", price: 60_000, available: true },
    { id: "s100", sku: "", label: "سایز ۱۰۰", price: null, available: true },
    { id: "s110", sku: "DBX1-110", label: "سایز ۱۱۰", price: 70_000, available: false },
  ],
};
const callOnly: PricingProduct = { id: "motor", sku: "MTR", name: "موتور", unitLabel: "عدد", price: null, available: true, variants: [] };
const gone: PricingProduct = { ...belt, id: "gone", name: "قرقره", available: false };

const products = new Map([belt, needle, callOnly, gone].map((p) => [p.id, p]));
const base = (over: Partial<PriceInput> = {}): PriceInput => ({
  lines: [{ productId: "belt", qty: 2 }],
  products,
  wholesalePercent: 0,
  coupon: null,
  shippingFee: 90_000,
  freeShippingOver: 0,
  minOrder: 0,
  ...over,
});
const rejects = (input: PriceInput, re: RegExp) =>
  assert.throws(() => priceCart(input), (e: Error & { status?: number }) => e.status === 400 && re.test(e.message));

test("line totals and subtotal come from the server's prices", () => {
  const r = priceCart(base());
  assert.equal(r.subtotal, 240_000);
  assert.deepEqual(r.items, [
    { productId: "belt", variantId: "", sku: "BLT-1", name: "تسمه", unitLabel: "عدد", qty: 2, unitPrice: 120_000, lineTotal: 240_000, retailPrice: 120_000, priceKind: "retail", unitCost: null },
  ]);
  assert.equal(r.discount, null);
  assert.equal(r.shippingFee, 90_000);
  assert.equal(r.total, 330_000);
});

test("extra fields sent by the browser change nothing", () => {
  const sneaky = { productId: "belt", qty: 2, price: 1, unitPrice: 1, total: 1 } as never;
  assert.equal(priceCart(base({ lines: [sneaky] })).total, 330_000);
});

test("wholesale and coupon do not stack; the larger wins and a tie goes to wholesale", () => {
  const w = priceCart(base({ wholesalePercent: 10, coupon: { code: "OFF5", percent: 5 } }));
  assert.deepEqual(w.discount, { kind: "wholesale", code: "", percent: 10, amount: 24_000 });
  assert.equal(w.couponApplied, false);
  assert.equal(w.total, 240_000 - 24_000 + 90_000);

  const c = priceCart(base({ wholesalePercent: 5, coupon: { code: "OFF10", percent: 10 } }));
  assert.deepEqual(c.discount, { kind: "coupon", code: "OFF10", percent: 10, amount: 24_000 });
  assert.equal(c.couponApplied, true);

  const tie = priceCart(base({ wholesalePercent: 10, coupon: { code: "OFF10", percent: 10 } }));
  assert.equal(tie.discount?.kind, "wholesale");
  assert.equal(tie.couponApplied, false);
});

test("discount never touches the shipping fee and rounds down", () => {
  const r = priceCart(base({ lines: [{ productId: "belt", qty: 1 }], wholesalePercent: 7, shippingFee: 100_000 }));
  assert.equal(r.discount?.amount, Math.floor(120_000 * 0.07));
  assert.equal(r.total, 120_000 - 8_400 + 100_000);
});

test("free shipping from the threshold, measured after discount", () => {
  assert.equal(priceCart(base({ freeShippingOver: 240_000 })).shippingFee, 0);
  const r = priceCart(base({ freeShippingOver: 240_000, wholesalePercent: 10 }));
  assert.equal(r.shippingFee, 90_000);
  assert.equal(priceCart(base({ freeShippingOver: 0 })).shippingFee, 90_000);
});

test("minimum order is checked after discount", () => {
  rejects(base({ minOrder: 250_000 }), /حداقل مبلغ سفارش/);
  assert.doesNotThrow(() => priceCart(base({ minOrder: 240_000 })));
  rejects(base({ minOrder: 240_000, wholesalePercent: 1 }), /حداقل مبلغ سفارش/);
});

test("quantity must be a whole number from 1 to 999", () => {
  for (const qty of [0, -1, 2.5, 1000, Number.NaN, "2" as unknown as number, 1e9]) {
    rejects(base({ lines: [{ productId: "belt", qty }] }), /تعداد/);
  }
  assert.equal(priceCart(base({ lines: [{ productId: "belt", qty: 999 }] })).subtotal, 999 * 120_000);
});

test("unknown, unavailable and call-for-price products are refused", () => {
  rejects(base({ lines: [{ productId: "nope", qty: 1 }] }), /محصول پیدا نشد/);
  rejects(base({ lines: [{ productId: "gone", qty: 1 }] }), /قرقره موجود نیست/);
  rejects(base({ lines: [{ productId: "motor", qty: 1 }] }), /روی تماس/);
  rejects(base({ lines: [] }), /سبد خرید خالی/);
  rejects(base({ lines: Array.from({ length: 101 }, () => ({ productId: "belt", qty: 1 })) }), /۱۰۰/);
});

test("variants: required, must exist, use their own price, sku and availability", () => {
  rejects(base({ lines: [{ productId: "needle", qty: 1 }] }), /گونه/);
  rejects(base({ lines: [{ productId: "needle", variantId: "s999", qty: 1 }] }), /گونه/);
  rejects(base({ lines: [{ productId: "needle", variantId: "s110", qty: 1 }] }), /سایز ۱۱۰.*موجود نیست/);
  const r = priceCart(base({ lines: [{ productId: "needle", variantId: "s90", qty: 3 }] }));
  assert.deepEqual(r.items[0], {
    productId: "needle",
    variantId: "s90",
    sku: "DBX1-90",
    name: "سوزن — سایز ۹۰",
    unitLabel: "بسته",
    qty: 3,
    unitPrice: 60_000,
    lineTotal: 180_000,
    retailPrice: 60_000,
    priceKind: "retail",
    unitCost: null,
  });
  /* گونه‌ی بدون قیمت و کد، قیمت و کد محصول را می‌گیرد */
  const fallback = priceCart(base({ lines: [{ productId: "needle", variantId: "s100", qty: 1 }] }));
  assert.equal(fallback.items[0].unitPrice, 50_000);
  assert.equal(fallback.items[0].sku, "DBX1");
  /* محصول بدون گونه، variantId را نادیده می‌گیرد */
  assert.equal(priceCart(base({ lines: [{ productId: "belt", variantId: "x", qty: 1 }] })).items[0].variantId, "");
});

test("duplicate lines of the same product/variant are merged", () => {
  const r = priceCart(
    base({
      lines: [
        { productId: "belt", qty: 1 },
        { productId: "needle", variantId: "s90", qty: 1 },
        { productId: "belt", qty: 2 },
      ],
    })
  );
  assert.equal(r.items.length, 2);
  assert.equal(r.items[0].qty, 3);
  assert.equal(r.subtotal, 3 * 120_000 + 60_000);
  rejects(base({ lines: [{ productId: "belt", qty: 500 }, { productId: "belt", qty: 500 }] }), /تعداد/);
});

/* ── سند ۳.۰: قیمت عمده‌ی کالا، پلکانی، کد محدود، مالیات، موجودی ── */
const bolt: PricingProduct = {
  id: "bolt",
  sku: "BLT-9",
  name: "پیچ",
  unitLabel: "عدد",
  price: 10_000,
  available: true,
  variants: [],
  categories: ["screws", "parts"],
  wholesalePrice: 8_000,
  wholesaleMinQty: 10,
  tiers: [
    { minQty: 50, price: 7_000 },
    { minQty: 100, price: 6_000 },
  ],
  sellable: 120,
  costPrice: 4_000,
};
const v3in = (over: Partial<PriceInput> = {}): PriceInput => ({
  lines: [{ productId: "bolt", qty: 5 }],
  products: new Map([["bolt", bolt]]),
  wholesalePercent: 0,
  coupon: null,
  shippingFee: 0,
  freeShippingOver: 0,
  minOrder: 0,
  ...over,
});
const v3 = (over: Partial<PriceInput> = {}) => priceCart(v3in(over));

test("wholesale unit price needs a wholesale account and the minimum quantity; tiers pick the best step", () => {
  assert.equal(v3({ lines: [{ productId: "bolt", qty: 20 }] }).items[0].unitPrice, 10_000, "retail customer pays retail");
  const below = v3({ wholesale: true, lines: [{ productId: "bolt", qty: 5 }] });
  assert.deepEqual([below.items[0].unitPrice, below.items[0].priceKind], [10_000, "retail"]);
  const w = v3({ wholesale: true, lines: [{ productId: "bolt", qty: 10 }] });
  assert.deepEqual([w.items[0].unitPrice, w.items[0].priceKind, w.items[0].retailPrice], [8_000, "wholesale", 10_000]);
  assert.deepEqual([v3({ wholesale: true, lines: [{ productId: "bolt", qty: 60 }] }).items[0].unitPrice], [7_000]);
  const t = v3({ wholesale: true, lines: [{ productId: "bolt", qty: 100 }] });
  assert.deepEqual([t.items[0].unitPrice, t.items[0].priceKind, t.items[0].unitCost, t.subtotal], [6_000, "tier", 4_000, 600_000]);
});

test("a percent wholesale discount does not stack on a product's own wholesale price", () => {
  const r = v3({ wholesale: true, wholesalePercent: 10, lines: [{ productId: "bolt", qty: 10 }] });
  assert.equal(r.subtotal, 80_000);
  assert.equal(r.discount, null);
});

test("a scoped coupon discounts only the products or categories it covers", () => {
  const products = new Map<string, PricingProduct>([
    ["bolt", bolt],
    ["belt", { ...bolt, id: "belt", sku: "B-1", name: "تسمه", price: 100_000, categories: ["belts"], wholesalePrice: null, tiers: [], sellable: null }],
  ]);
  const lines = [
    { productId: "bolt", qty: 1 },
    { productId: "belt", qty: 1 },
  ];
  const byCat = v3({ products, lines, coupon: { code: "SCREW", percent: 50, categories: ["parts"] } });
  assert.deepEqual([byCat.couponBase, byCat.discount?.amount], [10_000, 5_000]);
  const byProduct = v3({ products, lines, coupon: { code: "BELT", percent: 10, products: ["belt"] } });
  assert.deepEqual([byProduct.couponBase, byProduct.discount?.amount], [100_000, 10_000]);
  const none = v3({ products, lines: [{ productId: "bolt", qty: 1 }], coupon: { code: "BELT", percent: 10, products: ["belt"] } });
  assert.deepEqual([none.couponApplied, none.discount], [false, null]);
});

test("tax is on goods after discount, never on shipping", () => {
  const r = v3({ lines: [{ productId: "bolt", qty: 10 }], taxPercent: 10, coupon: { code: "OFF10", percent: 10 }, shippingFee: 50_000 });
  assert.equal(r.subtotal, 100_000);
  assert.equal(r.discount?.amount, 10_000);
  assert.deepEqual([r.tax, r.taxPercent], [9_000, 10]);
  assert.equal(r.total, 100_000 - 10_000 + 9_000 + 50_000);
  assert.equal(v3().tax, 0);
});

test("stock: more than the sellable quantity is refused with a clear message; untracked stock is unlimited", () => {
  rejects(v3in({ lines: [{ productId: "bolt", qty: 121 }] }), /فقط ۱۲۰/);
  rejects(v3in({ products: new Map([["bolt", { ...bolt, sellable: 0 }]]) }), /تمام شده/);
  assert.equal(v3({ products: new Map([["bolt", { ...bolt, sellable: null }]]), lines: [{ productId: "bolt", qty: 999 }] }).items[0].qty, 999);
});
