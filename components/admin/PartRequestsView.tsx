"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircle, Phone, Plus, Search } from "lucide-react";
import { adminFetch } from "@/lib/admin-client";
import type { AdminPartRequest, StaffOption } from "@/lib/admin/part-requests";
import {
  PART_REQUEST_SOURCE_LABEL,
  PART_REQUEST_STATUSES,
  PART_REQUEST_STATUS_LABEL,
  whatsappLink,
  type PartRequestSource,
  type PartRequestStatus,
  type TimelineKind,
} from "@/lib/part-request-types";
import { canMutate } from "@/lib/roles";
import type { SectionViewProps } from "./sections";
import { ProductPicker } from "./ProductPicker";
import { Button } from "./ui/Button";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { ImageInput } from "./ui/ImageInput";
import { Sheet } from "./ui/Sheet";
import { Toggle } from "./ui/Toggle";
import { toast } from "./ui/toast";
import { fa, faDate, toman } from "./format";

type View = PartRequestStatus | "open" | "all";
interface Page {
  items: AdminPartRequest[];
  total: number;
  counts: Partial<Record<PartRequestStatus | "open", number>>;
  staff: StaffOption[];
}

const TABS: { id: View; label: string }[] = [
  { id: "open", label: "باز" },
  { id: "new", label: PART_REQUEST_STATUS_LABEL.new },
  { id: "reviewing", label: PART_REQUEST_STATUS_LABEL.reviewing },
  { id: "identified", label: "شناسایی‌شده" },
  { id: "quoted", label: PART_REQUEST_STATUS_LABEL.quoted },
  { id: "ordered", label: "سفارش‌شده" },
  { id: "closed", label: PART_REQUEST_STATUS_LABEL.closed },
  { id: "all", label: "همه" },
];

const NOTE_KINDS: { id: TimelineKind; label: string }[] = [
  { id: "whatsapp", label: "خلاصه‌ی واتساپ" },
  { id: "call", label: "خلاصه‌ی تماس" },
  { id: "note", label: "یادداشت داخلی" },
];

const KIND_TAG: Partial<Record<TimelineKind, string>> = { whatsapp: "واتساپ", call: "تماس", note: "یادداشت", assign: "مسئول", created: "ثبت" };

const EMPTY_NEW = { source: "whatsapp" as PartRequestSource, phone: "", name: "", machine: "", description: "", summary: "", images: [] as string[] };

export function PartRequestsView({ state }: SectionViewProps) {
  const [view, setView] = useState<View>("open");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [mine, setMine] = useState(false);
  const [data, setData] = useState<Page | null>(null);
  const [open, setOpen] = useState<AdminPartRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /* فرم وضعیت */
  const [next, setNext] = useState<PartRequestStatus>("reviewing");
  const [answer, setAnswer] = useState("");
  const [price, setPrice] = useState("");
  const [productIds, setProductIds] = useState<string[]>([]);
  const [orderNo, setOrderNo] = useState("");
  /* یادداشت */
  const [noteKind, setNoteKind] = useState<TimelineKind>("whatsapp");
  const [note, setNote] = useState("");
  /* ثبت دستی */
  const [draft, setDraft] = useState<typeof EMPTY_NEW | null>(null);
  const canEdit = canMutate(state.me.role, "part-requests");
  const whatsappStore = state.settings?.brand?.whatsapp || "";

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    const p = new URLSearchParams({ status: view });
    if (debounced) p.set("q", debounced);
    if (mine) p.set("mine", "1");
    try {
      setData(await adminFetch<Page>(`/api/admin/part-requests?${p}`));
    } catch (err) {
      toast(err instanceof Error ? err.message : "خواندن درخواست‌ها انجام نشد", "error");
    }
  }, [view, debounced, mine]);
  useEffect(() => void load(), [load]);

  function show(r: AdminPartRequest) {
    setError("");
    setOpen(r);
    const i = PART_REQUEST_STATUSES.indexOf(r.status);
    setNext(r.status === "closed" ? "reviewing" : PART_REQUEST_STATUSES[Math.min(i + 1, PART_REQUEST_STATUSES.length - 1)]);
    setAnswer(r.answer);
    setPrice(r.quotedPrice !== null ? String(r.quotedPrice) : "");
    setProductIds(r.productId ? [r.productId] : []);
    setOrderNo(r.orderNo);
    setNote("");
  }

  async function act(body: Record<string, unknown>, success: string) {
    if (!open) return;
    setBusy(true);
    setError("");
    try {
      const { request } = await adminFetch<{ request: AdminPartRequest }>(`/api/admin/part-requests/${encodeURIComponent(open.no)}`, { method: "PATCH", body: JSON.stringify(body) });
      toast(success);
      show(request);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "انجام نشد");
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      const { request } = await adminFetch<{ request: AdminPartRequest }>("/api/admin/part-requests", { method: "POST", body: JSON.stringify(draft) });
      toast(`درخواست ${request.no} ثبت شد`);
      setDraft(null);
      await load();
      show(request);
    } catch (err) {
      setError(err instanceof Error ? err.message : "انجام نشد");
    } finally {
      setBusy(false);
    }
  }

  const r = open;
  const waText = r ? `سلام${r.name ? ` ${r.name}` : ""}، درباره‌ی درخواست قطعه‌ی ${r.no} در نوراکو:` : "";

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>درخواست قطعه</h1>
          <p>از فرم سایت، واتساپ یا تلفن؛ هر قدم با کد پیگیری و نام کارشناس ثبت می‌شود.</p>
        </div>
        {canEdit ? (
          <div className="adm-head-actions">
            <Button
              variant="primary"
              onClick={() => {
                setError("");
                setDraft({ ...EMPTY_NEW });
              }}
            >
              <Plus aria-hidden /> ثبت از واتساپ یا تلفن
            </Button>
          </div>
        ) : null}
      </div>
      <div className="adm-tabs" role="tablist" aria-label="وضعیت درخواست">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={view === t.id} className={view === t.id ? "on" : ""} onClick={() => setView(t.id)}>
            {t.label}
            {t.id !== "all" && data?.counts[t.id] ? ` (${fa(data.counts[t.id]!)})` : ""}
          </button>
        ))}
      </div>
      <div className="adm-toolbar">
        <div className="adm-search-box grow">
          <Search aria-hidden />
          <label htmlFor="pr-search" className="adm-sr-only">
            جستجوی درخواست
          </label>
          <input id="pr-search" type="search" placeholder="کد پیگیری، موبایل، مدل چرخ…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Toggle id="pr-mine" checked={mine} onChange={setMine} label="فقط درخواست‌های من" />
      </div>
      {data ? (
        <DataList
          rows={data.items}
          rowKey={(x) => x.no}
          onRowClick={show}
          caption="درخواست‌های قطعه"
          empty={debounced ? "درخواستی پیدا نشد." : "درخواستی در این فهرست نیست."}
          columns={[
            {
              key: "what",
              label: "درخواست",
              primary: true,
              render: (x) => (
                <span>
                  {x.description.slice(0, 60)}
                  {x.description.length > 60 ? "…" : ""}
                  <small className="adm-sub">
                    <span dir="ltr">{x.no}</span> — {faDate(x.createdAt)} — {PART_REQUEST_SOURCE_LABEL[x.source]}
                  </small>
                </span>
              ),
            },
            { key: "machine", label: "مدل چرخ", render: (x) => x.machine || "—" },
            { key: "who", label: "مشتری", desktopOnly: true, render: (x) => x.name || x.phone },
            { key: "assignee", label: "مسئول", desktopOnly: true, render: (x) => x.assignee.name || "—" },
            { key: "status", label: "وضعیت", render: (x) => <span className={`adm-badge${x.status === "new" ? " warn" : x.status === "ordered" ? " ok" : ""}`}>{x.staffLabel}</span> },
          ]}
        />
      ) : (
        <p className="adm-state">در حال بارگذاری…</p>
      )}

      <Sheet open={!!r} wide title={r ? `درخواست ${r.no}` : ""} onClose={() => setOpen(null)}>
        {r ? (
          <>
            {error ? (
              <p className="adm-form-error" role="alert">
                {error}
              </p>
            ) : null}
            <dl className="adm-info-list">
              <div>
                <dt>مشتری</dt>
                <dd>
                  {r.name || "—"} <span dir="ltr">{r.phone}</span>
                  {!r.hasAccount ? <small className="adm-sub">بی حساب در سایت</small> : null}
                </dd>
              </div>
              <div>
                <dt>وضعیت</dt>
                <dd>{r.staffLabel}</dd>
              </div>
              <div>
                <dt>مدل چرخ</dt>
                <dd>{r.machine || "—"}</dd>
              </div>
              <div>
                <dt>منبع و تاریخ</dt>
                <dd>
                  {PART_REQUEST_SOURCE_LABEL[r.source]} — {faDate(r.createdAt)}
                </dd>
              </div>
            </dl>
            <div className="adm-form-actions" style={{ justifyContent: "flex-start" }}>
              <a className="adm-btn adm-btn-secondary adm-btn-sm" href={`tel:${r.phone}`}>
                <Phone aria-hidden /> تماس
              </a>
              <a className="adm-btn adm-btn-secondary adm-btn-sm" href={whatsappLink(r.phone, waText)} target="_blank" rel="noreferrer">
                <MessageCircle aria-hidden /> پیام در واتساپ
              </a>
            </div>
            <p className="adm-order-block" style={{ whiteSpace: "pre-wrap" }}>
              {r.description}
            </p>
            {r.images.length ? (
              <div className="adm-images adm-order-block">
                {r.images.map((src) => (
                  <a key={src} href={src} target="_blank" rel="noreferrer" className="adm-image">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="عکس قطعه" />
                  </a>
                ))}
              </div>
            ) : null}

            {canEdit ? (
              <>
                <section className="adm-order-block" aria-labelledby="pr-status-h">
                  <h3 id="pr-status-h" className="adm-section-title">
                    قدم بعدی
                  </h3>
                  <Field label="وضعیت تازه" htmlFor="pr-next">
                    <select id="pr-next" value={next} onChange={(e) => setNext(e.target.value as PartRequestStatus)}>
                      {PART_REQUEST_STATUSES.filter((s) => s !== r.status).map((s) => (
                        <option key={s} value={s}>
                          {PART_REQUEST_STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {next === "identified" || next === "quoted" ? (
                    <ProductPicker
                      id="pr-product"
                      label="قطعه‌ی مطابق در فروشگاه (اختیاری)"
                      hint="مشتری از حسابش به صفحه‌ی همین کالا می‌رسد"
                      value={productIds}
                      onChange={(ids) => setProductIds(ids.slice(-1))}
                      known={[]}
                      exclude={[]}
                    />
                  ) : null}
                  {next === "quoted" ? (
                    <div className="adm-form-grid">
                      <Field label="پیام به مشتری" htmlFor="pr-answer" hint="در حساب مشتری دیده می‌شود و پیامک خبر می‌دهد" className="span-2">
                        <textarea id="pr-answer" rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="مثلاً «موجود است؛ کد DT-3، ارسال فردا»" />
                      </Field>
                      <Field label="قیمت اعلام‌شده (تومان، اختیاری)" htmlFor="pr-price" hint={price && Number(price.replace(/\D/g, "")) ? toman(Number(price.replace(/\D/g, ""))) : undefined}>
                        <input id="pr-price" dir="ltr" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} />
                      </Field>
                    </div>
                  ) : null}
                  {next === "ordered" ? (
                    <Field label="شماره‌ی سفارش" htmlFor="pr-order" hint="سفارشی که برای این درخواست ثبت شد">
                      <input id="pr-order" dir="ltr" value={orderNo} onChange={(e) => setOrderNo(e.target.value)} placeholder="N100023" />
                    </Field>
                  ) : null}
                  <div className="adm-form-actions">
                    <Button
                      variant="primary"
                      disabled={busy}
                      onClick={() =>
                        void act(
                          { action: "status", status: next, answer, quotedPrice: price, productId: productIds[0] || "", orderNo },
                          next === "quoted" ? "قیمت اعلام شد و پیامک رفت" : `وضعیت: ${PART_REQUEST_STATUS_LABEL[next]}`
                        )
                      }
                    >
                      ثبت «{PART_REQUEST_STATUS_LABEL[next]}»
                    </Button>
                  </div>
                </section>

                <section className="adm-order-block" aria-labelledby="pr-assign-h">
                  <h3 id="pr-assign-h" className="adm-section-title">
                    کارشناس مسئول
                  </h3>
                  <div className="adm-inline-form">
                    <Field label="مسئول" htmlFor="pr-assignee">
                      <select id="pr-assignee" value={r.assignee.phone} disabled={busy} onChange={(e) => void act({ action: "assign", phone: e.target.value }, "مسئول ثبت شد")}>
                        <option value="">بدون مسئول</option>
                        {(data?.staff || []).map((s) => (
                          <option key={s.phone} value={s.phone}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {r.assignee.phone !== state.me.phone ? (
                      <Button size="sm" disabled={busy} onClick={() => void act({ action: "assign", phone: state.me.phone }, "مسئول ثبت شد")}>
                        به من بسپار
                      </Button>
                    ) : null}
                  </div>
                </section>

                <section className="adm-order-block" aria-labelledby="pr-note-h">
                  <h3 id="pr-note-h" className="adm-section-title">
                    ثبت گفت‌وگو یا یادداشت
                  </h3>
                  <div className="adm-segmented" role="radiogroup" aria-label="نوع یادداشت">
                    {NOTE_KINDS.map((k) => (
                      <button key={k.id} type="button" role="radio" aria-checked={noteKind === k.id} className={noteKind === k.id ? "on" : ""} onClick={() => setNoteKind(k.id)}>
                        {k.label}
                      </button>
                    ))}
                  </div>
                  <Field label="متن" htmlFor="pr-note" hint={noteKind === "note" ? "فقط تیم می‌بیند" : "خلاصه‌ی آنچه گفته شد؛ مشتری نمی‌بیند"}>
                    <textarea id="pr-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
                  </Field>
                  <div className="adm-form-actions">
                    <Button
                      disabled={busy || !note.trim()}
                      onClick={() => {
                        void act({ action: "note", kind: noteKind, text: note }, "ثبت شد");
                      }}
                    >
                      ثبت در خط زمانی
                    </Button>
                  </div>
                </section>
              </>
            ) : null}

            {r.answer ? (
              <p className="adm-order-block">
                آخرین پیام به مشتری: {r.answer}
                {r.quotedPrice !== null ? ` — ${toman(r.quotedPrice)}` : ""}
              </p>
            ) : null}

            <section className="adm-order-block" aria-labelledby="pr-tl-h">
              <h3 id="pr-tl-h" className="adm-section-title">
                خط زمانی
              </h3>
              <ol className="adm-timeline">
                {[...r.timeline].reverse().map((t, i) => (
                  <li key={`${t.at}-${i}`}>
                    <span className="adm-timeline-tag">{t.kind === "status" && t.status ? PART_REQUEST_STATUS_LABEL[t.status] : KIND_TAG[t.kind] || ""}</span>
                    {t.text ? <span style={{ whiteSpace: "pre-wrap" }}>{t.text}</span> : null}
                    <small className="adm-sub">
                      {t.by} — {faDate(t.at)}
                    </small>
                  </li>
                ))}
              </ol>
            </section>
          </>
        ) : null}
      </Sheet>

      <Sheet
        open={!!draft}
        title="ثبت درخواست از واتساپ یا تلفن"
        onClose={() => setDraft(null)}
        footer={
          draft ? (
            <>
              <Button onClick={() => setDraft(null)} disabled={busy}>
                انصراف
              </Button>
              <Button variant="primary" onClick={() => void create()} disabled={busy}>
                ثبت درخواست
              </Button>
            </>
          ) : null
        }
      >
        {draft ? (
          <>
            {error ? (
              <p className="adm-form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="adm-segmented" role="radiogroup" aria-label="از کجا رسید؟">
              {(["whatsapp", "phone", "store"] as PartRequestSource[]).map((s) => (
                <button key={s} type="button" role="radio" aria-checked={draft.source === s} className={draft.source === s ? "on" : ""} onClick={() => setDraft({ ...draft, source: s })}>
                  {PART_REQUEST_SOURCE_LABEL[s]}
                </button>
              ))}
            </div>
            <div className="adm-form-grid">
              <Field label="موبایل مشتری" htmlFor="nr-phone" hint="اگر در سایت حساب دارد، درخواست در حسابش هم دیده می‌شود">
                <input id="nr-phone" dir="ltr" inputMode="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
              </Field>
              <Field label="نام (اختیاری)" htmlFor="nr-name">
                <input id="nr-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={60} />
              </Field>
              <Field label="مدل چرخ" htmlFor="nr-machine" className="span-2">
                <input id="nr-machine" value={draft.machine} onChange={(e) => setDraft({ ...draft, machine: e.target.value })} maxLength={80} placeholder="مثلاً JACK A5-AMH" />
              </Field>
              <Field label="چه قطعه‌ای می‌خواهد؟" htmlFor="nr-desc" className="span-2">
                <textarea id="nr-desc" rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={1000} />
              </Field>
              <Field label={draft.source === "whatsapp" ? "خلاصه‌ی گفت‌وگوی واتساپ" : "خلاصه‌ی گفت‌وگو"} htmlFor="nr-summary" hint="در خط زمانی می‌ماند" className="span-2">
                <textarea id="nr-summary" rows={3} value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} maxLength={1000} />
              </Field>
            </div>
            <ImageInput kind="requests" value={draft.images} onChange={(images) => setDraft({ ...draft, images })} max={3} label="عکس‌هایی که فرستاده (اختیاری)" />
            {whatsappStore ? <p className="adm-field-hint">واتساپ فروشگاه: {whatsappStore}</p> : null}
          </>
        ) : null}
      </Sheet>
    </div>
  );
}
