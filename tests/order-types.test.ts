import { test } from "node:test";
import assert from "node:assert/strict";
import { IRAN_PROVINCES, isProvince } from "../lib/sales/provinces";
import {
  NEXT_STATUS,
  ORDER_STATUSES,
  ORDER_STATUS_LABEL,
  PAY_METHOD_LABEL,
  PAY_STATUS_LABEL,
  canMoveTo,
  type OrderStatus,
} from "../lib/sales/order-types";
import { isMediaKind, isMediaUrl, MEDIA_KIND_ACTION } from "../lib/media";

test("31 provinces, official names", () => {
  assert.equal(IRAN_PROVINCES.length, 31);
  assert.equal(new Set(IRAN_PROVINCES).size, 31);
  assert.ok(isProvince("تهران"));
  assert.ok(isProvince("خراسان رضوی"));
  assert.ok(isProvince("کهگیلویه و بویراحمد"));
  assert.equal(isProvince("تهرون"), false);
  assert.equal(isProvince(""), false);
  assert.equal(isProvince(12), false);
});

test("status transitions follow the table, nothing else", () => {
  const allowed: Record<OrderStatus, OrderStatus[]> = {
    pending: ["confirmed", "cancelled"],
    confirmed: ["packing", "cancelled"],
    packing: ["shipped", "cancelled"],
    shipped: ["delivered", "cancelled"],
    delivered: [],
    cancelled: [],
  };
  assert.deepEqual(NEXT_STATUS, allowed);
  for (const from of ORDER_STATUSES) {
    for (const to of ORDER_STATUSES) {
      assert.equal(canMoveTo(from, to), allowed[from].includes(to), `${from}→${to}`);
    }
  }
  assert.equal(canMoveTo("pending", "nope" as OrderStatus), false);
});

test("Persian labels exist for every status and method", () => {
  assert.deepEqual(ORDER_STATUS_LABEL, {
    pending: "در انتظار تأیید",
    confirmed: "تأیید شد",
    packing: "در حال بسته‌بندی",
    shipped: "ارسال شد",
    delivered: "تحویل شد",
    cancelled: "لغو شد",
  });
  assert.deepEqual(Object.keys(PAY_METHOD_LABEL).sort(), ["cod", "online", "wallet"]);
  assert.deepEqual(Object.keys(PAY_STATUS_LABEL).sort(), ["failed", "paid", "unpaid"]);
});

test("customer part-request photos are a media kind of their own", () => {
  assert.ok(isMediaKind("requests"));
  assert.equal(MEDIA_KIND_ACTION.requests, "part-requests");
  assert.ok(isMediaUrl("/api/media/requests/1700000000000-abcdef012345.jpg", "requests"));
  assert.equal(isMediaUrl("/api/media/requests/1700000000000-abcdef012345.jpg", "products"), false);
});
