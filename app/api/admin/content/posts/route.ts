import { adminWrite, readJson } from "@/lib/admin/http";
import { createPost } from "@/lib/admin/content";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return adminWrite("content", async () => ({ post: await createPost(await readJson(req)) }), "افزودن مقاله");
}
