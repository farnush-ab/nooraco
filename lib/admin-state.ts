import { getCatalogMeta, getStoreSettings } from "@/lib/catalog-server";
import { ROLE_SECTIONS, type AdminSection, type StaffRole } from "@/lib/roles";
import type { StoreSettings } from "@/lib/store-settings";
import type { StaffUser } from "@/lib/admin-auth";
import { Product } from "@/models/Product";
import { User } from "@/models/User";

export interface AdminState {
  me: { name: string; phone: string; role: StaffRole };
  sections: AdminSection[];
  counts: { products: number; categories: number; brands: number; machines: number; customers: number };
  settings: Pick<StoreSettings, "brand" | "features">;
}

export async function buildAdminState(user: StaffUser): Promise<AdminState> {
  const [meta, settings, products, customers] = await Promise.all([
    getCatalogMeta(),
    getStoreSettings(),
    Product.countDocuments(),
    User.countDocuments({ role: "customer" }),
  ]);
  return {
    me: { name: user.name || "", phone: user.phone, role: user.role },
    sections: [...ROLE_SECTIONS[user.role]],
    counts: {
      products,
      categories: meta.categories.length,
      brands: meta.brands.length,
      machines: meta.machines.length,
      customers,
    },
    settings: { brand: settings.brand, features: settings.features },
  };
}
