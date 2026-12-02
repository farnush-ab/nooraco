"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileSpreadsheet, Filter, Plus, Search } from "lucide-react";
import { CsvDialog } from "./CsvDialog";
import { adminFetch } from "@/lib/admin-client";
import type { Product } from "@/lib/catalog-types";
import type { ProductPage } from "@/lib/admin/products";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { Sheet } from "./ui/Sheet";
import { toast } from "./ui/toast";
import { ProductForm, draftFromProduct, draftToBody, emptyDraft, similarDraft, type ProductDraft } from "./ProductForm";

const fa = (n: number) => n.toLocaleString("fa-IR");
const priceText = (p: Product) => (p.price === null ? "قیمت روی تماس" : `${fa(p.price)} تومان`);

interface Filters {
  category: string;
  brand: string;
  available: "" | "yes" | "no";
}
const NO_FILTERS: Filters = { category: "", brand: "", available: "" };

export function ProductsView({ state, reload }: SectionViewProps) {
  const catalog = state.catalog || { categories: [], brands: [], machines: [] };
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filters, setFiltersRaw] = useState<Filters>(NO_FILTERS);
  /* فیلتر تازه همیشه از صفحه‌ی ۱؛ در همان به‌روزرسانی، تا دوبار درخواست نرود */
  const setFilters = (f: Filters) => {
    setFiltersRaw(f);
    setPage(1);
  };
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ProductPage | null>(null);
  const [loadError, setLoadError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      const next = q.trim();
      if (next !== debounced) {
        setDebounced(next);
        setPage(1);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, debounced]);
  /* شماره‌ی آخرین درخواست؛ پاسخ درخواستِ قدیمی‌تر که دیر برسد نادیده گرفته می‌شود */
  const latest = useRef(0);

  const fetchList = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    if (debounced) params.set("q", debounced);
    if (filters.category) params.set("category", filters.category);
    if (filters.brand) params.set("brand", filters.brand);
    if (filters.available) params.set("available", filters.available);
    try {
      const seq = ++latest.current;
      const result = await adminFetch<ProductPage>(`/api/admin/products?${params}`);
      if (seq !== latest.current) return;
      /* بعد از حذف آخرین محصولِ آخرین صفحه، به صفحه‌ی قبل برمی‌گردیم */
      const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
      if (!result.items.length && page > lastPage) {
        setPage(lastPage);
        return;
      }
      setData(result);
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "خواندن محصولات انجام نشد");
    }
  }, [page, debounced, filters]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const activeFilters = Object.values(filters).filter(Boolean).length;
  const categoryName = (id: string) => catalog.categories.find((c) => c.id === id)?.name || id;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  async function open(p: Product) {
    setFormError("");
    try {
      const { product } = await adminFetch<{ product: Product }>(`/api/admin/products/${encodeURIComponent(p.id)}`);
      setDraft(draftFromProduct(product));
    } catch (err) {
      toast(err instanceof Error ? err.message : "خواندن محصول انجام نشد", "error");
    }
  }

  async function save(addSimilar: boolean) {
    if (!draft) return;
    setBusy(true);
    setFormError("");
    try {
      const path = draft.id ? `/api/admin/products/${encodeURIComponent(draft.id)}` : "/api/admin/products";
      await adminFetch(path, { method: draft.id ? "PATCH" : "POST", body: JSON.stringify(draftToBody(draft)) });
      toast("ذخیره شد");
      setDraft(addSimilar ? similarDraft(draft) : null);
      await Promise.all([fetchList(), reload()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "ذخیره انجام نشد");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!draft?.id) return;
    setConfirmDelete(false);
    setBusy(true);
    try {
      await adminFetch(`/api/admin/products/${encodeURIComponent(draft.id)}`, { method: "DELETE" });
      toast("حذف شد");
      setDraft(null);
      await Promise.all([fetchList(), reload()]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "حذف انجام نشد", "error");
    } finally {
      setBusy(false);
    }
  }

  const filterFields = (prefix: string) => (
    <>
      <Field label="دسته" htmlFor={`${prefix}-cat`}>
        <select id={`${prefix}-cat`} value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
          <option value="">همه‌ی دسته‌ها</option>
          {catalog.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.parent ? `— ${c.name}` : c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="برند" htmlFor={`${prefix}-brand`}>
        <select id={`${prefix}-brand`} value={filters.brand} onChange={(e) => setFilters({ ...filters, brand: e.target.value })}>
          <option value="">همه‌ی برندها</option>
          {catalog.brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="موجودی" htmlFor={`${prefix}-av`}>
        <select id={`${prefix}-av`} value={filters.available} onChange={(e) => setFilters({ ...filters, available: e.target.value as Filters["available"] })}>
          <option value="">همه</option>
          <option value="yes">موجود</option>
          <option value="no">ناموجود</option>
        </select>
      </Field>
    </>
  );

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>محصولات</h1>
          <p>جستجو با نام، کد قطعه یا مدل چرخ.</p>
        </div>
        <div className="adm-head-actions">
          <Button onClick={() => setCsvOpen(true)}>
            <FileSpreadsheet aria-hidden /> ورود و خروج اکسل
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setFormError("");
              setDraft(emptyDraft(filters.category));
            }}
          >
            <Plus aria-hidden /> افزودن محصول
          </Button>
        </div>
      </div>

      <CsvDialog open={csvOpen} onClose={() => setCsvOpen(false)} onImported={async () => void (await Promise.all([fetchList(), reload()]))} />

      <div className="adm-toolbar">
        <div className="adm-search-box grow">
          <Search aria-hidden />
          <label htmlFor="p-search" className="adm-sr-only">
            جستجوی محصول
          </label>
          <input id="p-search" type="search" placeholder="نام، کد قطعه یا مدل چرخ" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="adm-filters-inline">{filterFields("pf")}</div>
        <Button className="adm-filters-btn" onClick={() => setFiltersOpen(true)}>
          <Filter aria-hidden /> فیلترها{activeFilters ? ` (${fa(activeFilters)})` : ""}
        </Button>
      </div>

      {loadError ? (
        <p className="adm-form-error" role="alert">
          {loadError}
        </p>
      ) : null}
      {data ? (
        <>
          <p className="adm-result-count" aria-live="polite">
            {fa(data.total)} محصول
          </p>
          <DataList
            rows={data.items}
            rowKey={(p) => p.id}
            onRowClick={(p) => void open(p)}
            caption="محصولات"
            empty={debounced || activeFilters ? "نتیجه‌ای پیدا نشد." : "هنوز محصولی ثبت نشده است."}
            columns={[
              {
                key: "name",
                label: "محصول",
                primary: true,
                render: (p) => (
                  <span className="adm-brand-cell">
                    {p.images[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.images[0]} alt="" className="adm-thumb" />
                    ) : (
                      <span className="adm-thumb adm-thumb-empty" aria-hidden />
                    )}
                    <span>
                      {p.name}
                      <small className="adm-sub" dir="ltr">
                        {p.sku}
                      </small>
                    </span>
                  </span>
                ),
              },
              { key: "cat", label: "دسته", render: (p) => categoryName(p.category) },
              { key: "price", label: "قیمت", render: priceText },
              { key: "av", label: "وضعیت", render: (p) => (p.available ? "موجود" : "ناموجود") },
            ]}
          />
          {pages > 1 ? (
            <nav className="adm-pager" aria-label="صفحه‌بندی">
              <Button size="sm" onClick={() => setPage((n) => Math.max(1, n - 1))} disabled={page <= 1}>
                <ChevronRight aria-hidden /> قبلی
              </Button>
              <span>
                صفحه‌ی {fa(page)} از {fa(pages)}
              </span>
              <Button size="sm" onClick={() => setPage((n) => Math.min(pages, n + 1))} disabled={page >= pages}>
                بعدی <ChevronLeft aria-hidden />
              </Button>
            </nav>
          ) : null}
        </>
      ) : (
        <p className="adm-state">در حال بارگذاری…</p>
      )}

      <Sheet
        open={filtersOpen}
        title="فیلترها"
        onClose={() => setFiltersOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setFilters(NO_FILTERS)}>
              پاک کردن
            </Button>
            <Button variant="primary" onClick={() => setFiltersOpen(false)}>
              نمایش نتایج
            </Button>
          </>
        }
      >
        <div className="adm-form-grid">{filterFields("pfm")}</div>
      </Sheet>

      <Sheet
        open={!!draft}
        wide
        title={draft?.id ? "ویرایش محصول" : "افزودن محصول"}
        onClose={() => setDraft(null)}
        footer={
          draft ? (
            <>
              {draft.id ? (
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                  حذف محصول
                </Button>
              ) : (
                <Button onClick={() => void save(true)} disabled={busy}>
                  ذخیره و افزودن مشابه
                </Button>
              )}
              <Button variant="primary" onClick={() => void save(false)} disabled={busy}>
                ذخیره
              </Button>
            </>
          ) : null
        }
      >
        {draft ? <ProductForm draft={draft} setDraft={setDraft} catalog={catalog} error={formError} onSubmit={() => void save(false)} /> : null}
      </Sheet>

      <ConfirmDialog
        open={confirmDelete}
        title="حذف محصول"
        message={draft ? `«${draft.name}» (${draft.sku}) و عکس‌هایش حذف شود؟` : ""}
        confirmLabel="حذف"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
