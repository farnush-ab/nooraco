import { dbConnect } from "@/lib/mongodb";
import { ensureSeeded } from "@/lib/seed";
import { DEFAULT_SETTINGS, type StoreSettings } from "@/lib/store-settings";
import type {
  Brand as BrandT,
  Category as CategoryT,
  Faq as FaqT,
  Machine as MachineT,
  MachineBrand as MachineBrandT,
  Post as PostT,
  Product as ProductT,
  SiteStat,
} from "@/lib/catalog-types";
import { Brand } from "@/models/Brand";
import { Faq } from "@/models/Faq";
import { Post } from "@/models/Post";
import { Category } from "@/models/Category";
import { Machine } from "@/models/Machine";
import { MachineBrand } from "@/models/MachineBrand";
import { Product } from "@/models/Product";
import { toProduct, toPublicProduct } from "@/lib/product-shape";
import { Settings } from "@/models/Settings";
import { globalSingleton } from "@/lib/global-store";

/* کش کوتاه: هر تغییر در پنل باید بعد از نوشتن invalidateStoreCache() را صدا بزند
   تا سایت فوراً آن را ببیند. */
const CACHE_MS = 3000;

interface Entry<T> {
  at: number;
  value: Promise<T>;
}
/* روی globalThis، تا invalidate در یک route کش همه‌ی routeها را خالی کند */
const cache = globalSingleton("store-cache", () => new Map<string, Entry<unknown>>());

export function invalidateStoreCache() {
  cache.clear();
}

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key) as Entry<T> | undefined;
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  value.catch(() => {
    if (cache.get(key)?.value === value) cache.delete(key);
  });
  return value;
}

async function ready() {
  await dbConnect();
  await ensureSeeded();
}

/** فیلدهای مانگوس (_id، __v، timestamps) را از یک سند lean حذف می‌کند. */
function clean<T>(doc: Record<string, unknown>): T {
  const { _id, __v, createdAt, updatedAt, ...rest } = doc;
  void _id; void __v; void createdAt; void updatedAt;
  return rest as T;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);
}

/** ادغام عمیق: هر کلیدی که در سند نیست (یا undefined است) از پیش‌فرض می‌آید. */
function deepMerge<T>(base: T, over: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(over)) return (over === undefined || over === null ? base : over) as T;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) continue;
    out[k] = k in base ? deepMerge((base as Record<string, unknown>)[k], v) : v;
  }
  return out as T;
}

export async function getStoreSettings(): Promise<StoreSettings> {
  return cached("settings", async () => {
    await ready();
    const raw = await Settings.findOne({ key: "store" }).lean();
    const stored = raw ? clean<Record<string, unknown>>(raw as unknown as Record<string, unknown>) : {};
    delete stored.key;
    return deepMerge(DEFAULT_SETTINGS, stored);
  });
}

export interface CatalogMeta {
  categories: CategoryT[];
  brands: BrandT[];
  machines: MachineT[];
  /** برندهای چرخ (جدا از برند قطعه) */
  machineBrands: MachineBrandT[];
}

export async function getCatalogMeta(): Promise<CatalogMeta> {
  return cached("meta", async () => {
    await ready();
    const [categories, brands, machines, machineBrands] = await Promise.all([
      Category.find().sort({ sort: 1 }).lean(),
      Brand.find().sort({ sort: 1 }).lean(),
      Machine.find().sort({ sort: 1 }).lean(),
      MachineBrand.find().sort({ sort: 1, name: 1 }).lean(),
    ]);
    return {
      categories: categories.map((d) => clean<CategoryT>(d as unknown as Record<string, unknown>)),
      brands: brands.map((d) => clean<BrandT>(d as unknown as Record<string, unknown>)),
      machines: machines.map((d) => clean<MachineT>(d as unknown as Record<string, unknown>)),
      machineBrands: machineBrands.map((d) => clean<MachineBrandT>(d as unknown as Record<string, unknown>)),
    };
  });
}

export async function getFeaturedProducts(): Promise<ProductT[]> {
  return cached("featured", async () => {
    await ready();
    const docs = await Product.find({ featured: true }).sort({ sort: 1 }).lean();
    return docs.map((d) => toPublicProduct(toProduct(d)));
  });
}

export interface PublicContent {
  posts: PostT[];
  faqs: FaqT[];
  stats: SiteStat[];
}

export function toPost(doc: unknown): PostT {
  const p = clean<Omit<PostT, "publishedAt"> & { publishedAt: Date | string }>(doc as Record<string, unknown>);
  return { ...p, publishedAt: new Date(p.publishedAt).toISOString() };
}

/** محتوای منتشرشده برای سایت: مجله (جدیدترین اول)، سؤالات (به ترتیب) و آمار */
export async function getContent(): Promise<PublicContent> {
  return cached("content", async () => {
    await ready();
    const [posts, faqs, settings] = await Promise.all([
      Post.find({ published: true }).sort({ publishedAt: -1 }).lean(),
      Faq.find({ published: true }).sort({ sort: 1 }).lean(),
      getStoreSettings(),
    ]);
    return {
      posts: posts.map(toPost),
      faqs: faqs.map((d) => clean<FaqT>(d as unknown as Record<string, unknown>)),
      stats: settings.content.stats,
    };
  });
}
