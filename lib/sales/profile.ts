/* حساب مشتری: نام و آدرس‌های ذخیره‌شده */
import { randomBytes } from "node:crypto";
import { AdminError } from "@/lib/admin-error";
import { normalizeFaText } from "@/lib/text";
import { User, type SavedAddress, type WholesaleRequest } from "@/models/User";
import { parseAddress } from "./address";
import type { Customer } from "./http";

export const MAX_ADDRESSES = 5;
const bad = (m: string, status = 400) => new AdminError(m, status);

export interface PublicProfile {
  phone: string;
  name: string;
  customerType: "retail" | "wholesale";
  wholesalePercent: number;
  wholesaleRequest: Omit<WholesaleRequest, "requestedAt"> & { requestedAt: string | null };
  walletBalance: number;
  addresses: SavedAddress[];
}

const plainAddress = (a: SavedAddress): SavedAddress => ({
  id: a.id,
  label: a.label || "",
  province: a.province,
  city: a.city,
  address: a.address,
  postalCode: a.postalCode,
  recipientName: a.recipientName,
  recipientPhone: a.recipientPhone,
});

export async function getProfile(c: Customer): Promise<PublicProfile> {
  const u = await User.findById(c.id).lean();
  if (!u) throw bad("حساب پیدا نشد", 404);
  const w = u.wholesaleRequest || { status: "none", shopName: "", city: "", note: "", requestedAt: null };
  return {
    phone: u.phone,
    name: u.name || "",
    customerType: u.customerType || "retail",
    wholesalePercent: u.customerType === "wholesale" ? u.wholesalePercent || 0 : 0,
    wholesaleRequest: { status: w.status, shopName: w.shopName, city: w.city, note: w.note, requestedAt: w.requestedAt ? new Date(w.requestedAt).toISOString() : null },
    walletBalance: u.walletBalance || 0,
    addresses: (u.addresses || []).map(plainAddress),
  };
}

export async function updateProfile(c: Customer, raw: unknown): Promise<PublicProfile> {
  const input = (raw && typeof raw === "object" ? raw : {}) as { name?: unknown };
  const name = normalizeFaText(typeof input.name === "string" ? input.name : "");
  if (name.length > 40) throw bad("نام حداکثر ۴۰ نویسه است");
  await User.updateOne({ _id: c.id }, { $set: { name } });
  return getProfile(c);
}

export async function listAddresses(c: Customer): Promise<SavedAddress[]> {
  return (await getProfile(c)).addresses;
}

export async function addAddress(c: Customer, raw: unknown): Promise<SavedAddress[]> {
  const a = parseAddress(raw);
  const label = normalizeFaText(typeof (raw as { label?: unknown })?.label === "string" ? (raw as { label: string }).label : "").slice(0, 20);
  /* سقف در خود کوئری: اگر خانه‌ی پنجم پر است چیزی اضافه نمی‌شود */
  const res = await User.updateOne(
    { _id: c.id, [`addresses.${MAX_ADDRESSES - 1}`]: { $exists: false } },
    { $push: { addresses: { id: randomBytes(4).toString("hex"), label, ...a } } }
  );
  if (!res.matchedCount) throw bad(`حداکثر ${MAX_ADDRESSES.toLocaleString("fa-IR")} آدرس می‌شود ذخیره کرد`);
  return listAddresses(c);
}

export async function deleteAddress(c: Customer, id: string): Promise<SavedAddress[]> {
  await User.updateOne({ _id: c.id }, { $pull: { addresses: { id: String(id || "") } } });
  return listAddresses(c);
}
