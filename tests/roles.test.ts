import { test } from "node:test";
import assert from "node:assert/strict";
import { ROLE_SECTIONS, canAccessSection, canMutate, isStaffRole, type AdminSection, type MutateAction, type StaffRole } from "../lib/roles";

const SEES: Record<Exclude<StaffRole, "owner">, AdminSection[]> = {
  orders: ["dashboard", "orders", "payments", "wallet", "coupons", "customers", "insights", "shipping", "part-requests", "reports"],
  catalog: ["dashboard", "products", "categories", "brands", "machines", "content", "insights", "reports"],
  support: ["dashboard", "orders", "wallet", "coupons", "customers", "insights", "part-requests", "reports"],
};
const CHANGES: Record<Exclude<StaffRole, "owner">, MutateAction[]> = {
  orders: ["orders", "orders.cancel", "payments", "wallet", "coupons", "customers", "customers.wholesale", "insights", "shipping", "part-requests"],
  catalog: ["products", "categories", "brands", "machines", "content"],
  support: ["orders", "customers", "insights", "part-requests"],
};
const ALL_ACTIONS: MutateAction[] = [
  "orders", "orders.cancel", "payments", "wallet", "coupons", "products", "categories", "brands", "machines",
  "customers", "customers.wholesale", "insights", "team", "shipping", "part-requests", "content", "security", "settings",
];

test("owner sees all 18 sections and may change everything", () => {
  assert.equal(new Set(ROLE_SECTIONS.owner).size, 18);
  for (const a of ALL_ACTIONS) assert.equal(canMutate("owner", a), true, a);
});

for (const role of ["orders", "catalog", "support"] as const) {
  test(`${role}: visible sections match the access table`, () => {
    assert.deepEqual([...ROLE_SECTIONS[role]].sort(), [...SEES[role]].sort());
    for (const s of ROLE_SECTIONS.owner) assert.equal(canAccessSection(role, s), SEES[role].includes(s), s);
  });
  test(`${role}: allowed changes match the access table`, () => {
    for (const a of ALL_ACTIONS) assert.equal(canMutate(role, a), CHANGES[role].includes(a), a);
  });
}

test("team, security and settings are owner-only", () => {
  for (const role of ["orders", "catalog", "support"] as const) {
    for (const s of ["team", "security", "settings"] as const) {
      assert.equal(canAccessSection(role, s), false);
      assert.equal(canMutate(role, s), false);
    }
  }
});

test("isStaffRole", () => {
  assert.equal(isStaffRole("customer"), false);
  assert.equal(isStaffRole(undefined), false);
  assert.equal(isStaffRole("catalog"), true);
});
