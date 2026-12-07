import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

/** یک MongoDB واقعیِ درون‌حافظه‌ای برای تست. MONGODB_URI را ست می‌کند. */
export async function startTestDb(): Promise<{ uri: string; stop: () => Promise<void> }> {
  const server = await MongoMemoryServer.create();
  const uri = server.getUri("nooraco-test");
  process.env.MONGODB_URI = uri;
  /* تست‌ها روی داده‌ی seed لندینگ نوشته شده‌اند؛ درون‌ریزی کاتالوگ تست جدای خودش را دارد */
  process.env.SKIP_CATALOG_IMPORTS = "1";
  global.mongooseCache = undefined;
  return {
    uri,
    async stop() {
      await mongoose.disconnect();
      global.mongooseCache = undefined;
      await server.stop();
    },
  };
}
