import { addAddress, deleteAddress, listAddresses } from "@/lib/sales/profile";
import { customerRoute, readJson } from "@/lib/sales/http";

export const dynamic = "force-dynamic";

export function GET() {
  return customerRoute(async (c) => ({ addresses: await listAddresses(c) }));
}

export function POST(req: Request) {
  return customerRoute(async (c) => ({ addresses: await addAddress(c, await readJson(req)) }));
}

/** ?id= */
export function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || "";
  return customerRoute(async (c) => ({ addresses: await deleteAddress(c, id) }));
}
