import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL_SECTIONS,
  ROLE_SECTIONS,
  canAccessSection,
  canMutate,
  canSeeCost,
  isStaffRole,
  needsApproval,
  normalizeRole,
  type AdminSection,
  type MutateAction,
  type StaffRole,
} from "../lib/roles";

const SEES: Record<Exclude<StaffRole, "owner">, AdminSection[]> = {
  sales: ["dashboard", "orders", "payments", "wallet", "coupons", "products", "inventory", "customers", "insights", "shipping", "part-requests", "reports"],
  accountant: ["dashboard", "orders", "payments", "wallet", "coupons", "products", "customers", "reports"],
  warehouse: ["dashboard", "orders", "products", "inventory", "part-requests", "reports"],
  content: ["dashboard", "products", "inventory", "categories", "brands", "machines", "content", "reports"],
};
const CHANGES: Record<Exclude<StaffRole, "owner">, MutateAction[]> = {
  sales: ["orders", "orders.cancel", "coupons", "customers", "customers.wholesale", "insights", "shipping", "part-requests"],
  accountant: ["payments", "wallet", "products.price"],
  warehouse: ["orders", "inventory", "part-requests"],
  content: ["products", "products.price", "categories", "brands", "machines", "content"],
};
const ALL_ACTIONS: MutateAction[] = [
  "orders", "orders.cancel", "payments", "wallet", "coupons", "products", "products.price", "inventory", "categories", "brands", "machines",
  "customers", "customers.wholesale", "insights", "team", "approvals", "shipping", "part-requests", "content", "security", "settings",
];
const ROLES = ["sales", "accountant", "warehouse", "content"] as const;

test("owner sees every section and may change everything", () => {
  assert.deepEqual([...ROLE_SECTIONS.owner].sort(), [...ALL_SECTIONS].sort());
  for (const a of ALL_ACTIONS) assert.equal(canMutate("owner", a), true, a);
});

for (const role of ROLES) {
  test(`${role}: visible sections match the access table`, () => {
    assert.deepEqual([...ROLE_SECTIONS[role]].sort(), [...SEES[role]].sort());
    for (const s of ALL_SECTIONS) assert.equal(canAccessSection(role, s), SEES[role].includes(s), s);
  });
  test(`${role}: allowed changes match the access table`, () => {
    for (const a of ALL_ACTIONS) assert.equal(canMutate(role, a), CHANGES[role].includes(a), a);
  });
}

test("team, approvals, activity, security and settings are owner-only", () => {
  for (const role of ROLES) {
    for (const s of ["team", "approvals", "activity", "security", "settings"] as const) assert.equal(canAccessSection(role, s), false, `${role} ${s}`);
    for (const a of ["team", "approvals", "security", "settings"] as const) assert.equal(canMutate(role, a), false, `${role} ${a}`);
  }
});

test("cost and profit are for owner and accountant only; only owner skips approval", () => {
  assert.deepEqual(
    (["owner", ...ROLES] as StaffRole[]).filter(canSeeCost),
    ["owner", "accountant"]
  );
  assert.equal(needsApproval("owner"), false);
  for (const r of ROLES) assert.equal(needsApproval(r), true);
});

test("legacy roles map onto the new ones", () => {
  assert.equal(normalizeRole("orders"), "sales");
  assert.equal(normalizeRole("support"), "sales");
  assert.equal(normalizeRole("catalog"), "content");
  assert.equal(normalizeRole("warehouse"), "warehouse");
  assert.equal(normalizeRole("customer"), null);
  assert.equal(normalizeRole(undefined), null);
});

test("isStaffRole", () => {
  assert.equal(isStaffRole("customer"), false);
  assert.equal(isStaffRole(undefined), false);
  assert.equal(isStaffRole("content"), true);
  assert.equal(isStaffRole("catalog"), false);
});
