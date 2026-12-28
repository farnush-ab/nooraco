"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { STAFF_ROLES, TEAM_ROLE_HINT, TEAM_ROLE_LABEL, type StaffRole } from "@/lib/roles";
import type { TeamMember } from "@/lib/admin/team";
import type { SectionViewProps } from "./sections";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { DataList } from "./ui/DataList";
import { Field } from "./ui/Field";
import { Sheet } from "./ui/Sheet";
import { Toggle } from "./ui/Toggle";
import { useAdminAction } from "./ui/useAdminAction";

const fa = (n: number) => n.toLocaleString("fa-IR");
const roleName = (r: StaffRole) => TEAM_ROLE_LABEL[r].split("—")[0].trim();
/** یک خط درباره‌ی این‌که هر نقش چه کاری می‌کند */
const roleScope = (r: StaffRole) => TEAM_ROLE_HINT[r];

function lastSeen(iso: string | null): string {
  if (!iso) return "هنوز وارد نشده";
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "medium" }).format(new Date(iso));
}

export function TeamView({ state, reload }: SectionViewProps) {
  const team = state.team || [];
  const me = state.me.phone;
  const [draft, setDraft] = useState<{ name: string; phone: string; role: StaffRole; techExpert: boolean } | null>(null);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const { run, busy, error, setError } = useAdminAction(reload);

  const label = (m: TeamMember) => m.name || m.phone;
  const patch = (m: TeamMember, body: object) =>
    run(`/api/admin/team/${encodeURIComponent(m.phone)}`, { method: "PATCH", body }, "ذخیره شد");

  async function add() {
    if (!draft) return;
    const ok = await run("/api/admin/team", { method: "POST", body: draft }, "ذخیره شد");
    if (ok) setDraft(null);
  }

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1>تیم ادمین</h1>
          <p>چه کسانی وارد پنل می‌شوند و هرکدام چه کاری می‌کنند. فروشگاه همیشه دست‌کم یک مدیر فعال دارد.</p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            setError("");
            setDraft({ name: "", phone: "", role: "sales", techExpert: false });
          }}
        >
          <Plus aria-hidden /> افزودن عضو
        </Button>
      </div>

      <DataList
        rows={team}
        rowKey={(m) => m.phone}
        caption="تیم ادمین"
        empty="عضوی نیست."
        columns={[
          {
            key: "name",
            label: "نام",
            primary: true,
            render: (m) => (
              <span>
                {label(m)}
                {m.phone === me ? <span className="adm-badge">شما</span> : null}
                {m.techExpert ? <span className="adm-badge">کارشناس فنی</span> : null}
              </span>
            ),
          },
          { key: "phone", label: "شماره", render: (m) => <span dir="ltr">{m.phone}</span> },
          { key: "role", label: "نقش", render: (m) => roleName(m.role) },
          { key: "status", label: "وضعیت", render: (m) => (m.active ? "فعال" : "معلق") },
          { key: "last", label: "آخرین ورود", render: (m) => lastSeen(m.lastLoginAt), desktopOnly: true },
        ]}
        actions={(m) =>
          m.phone === me ? null : (
            <>
              <Button size="sm" onClick={() => setEditing(m)} aria-label={`تغییر نقش ${label(m)}`}>
                نقش
              </Button>
              <Button size="sm" onClick={() => void patch(m, { active: !m.active })} disabled={busy} aria-label={`${m.active ? "تعلیق" : "فعال‌سازی"} ${label(m)}`}>
                {m.active ? "تعلیق" : "فعال‌سازی"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setRemoving(m)} aria-label={`حذف ${label(m)} از تیم`}>
                حذف
              </Button>
            </>
          )
        }
      />

      <Sheet
        open={!!draft}
        title="افزودن عضو"
        onClose={() => setDraft(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              انصراف
            </Button>
            <Button variant="primary" onClick={() => void add()} disabled={busy}>
              ذخیره
            </Button>
          </>
        }
      >
        {draft ? (
          <form
            className="adm-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            {error ? (
              <p className="adm-form-error span-2" role="alert">
                {error}
              </p>
            ) : null}
            <Field label="نام" htmlFor="tm-name">
              <input id="tm-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required />
            </Field>
            <Field label="شماره موبایل" htmlFor="tm-phone" hint="با همین شماره و کد پیامکی وارد پنل می‌شود">
              <input id="tm-phone" type="tel" inputMode="tel" dir="ltr" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} required />
            </Field>
            <Field label="نقش" htmlFor="tm-role" className="span-2" hint={`دسترسی: ${roleScope(draft.role)}`}>
              <select id="tm-role" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as StaffRole })}>
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {roleName(r)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="span-2">
              <Toggle
                id="tm-expert"
                checked={draft.techExpert}
                onChange={(v) => setDraft({ ...draft, techExpert: v })}
                label="کارشناس فنی (تأیید سازگاری با مدل چرخ و قطعات جایگزین)"
              />
            </div>
          </form>
        ) : null}
      </Sheet>

      <Sheet open={!!editing} title={editing ? `نقش ${label(editing)}` : ""} onClose={() => setEditing(null)}>
        {editing ? (
          <div className="adm-role-pick" role="radiogroup" aria-label="نقش">
            {STAFF_ROLES.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={editing.role === r}
                className={editing.role === r ? "on" : ""}
                disabled={busy}
                onClick={async () => {
                  const ok = await patch(editing, { role: r });
                  if (ok) setEditing(null);
                }}
              >
                <b>{roleName(r)}</b>
                <small>{roleScope(r)}</small>
              </button>
            ))}
            <div className="adm-role-expert">
              <Toggle
                id="tm-expert-edit"
                checked={editing.techExpert}
                disabled={busy}
                onChange={async (v) => {
                  const ok = await patch(editing, { techExpert: v });
                  if (ok) setEditing({ ...editing, techExpert: v });
                }}
                label="کارشناس فنی (تأیید سازگاری و قطعات جایگزین)"
              />
            </div>
          </div>
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={!!removing}
        title="حذف از تیم"
        message={removing ? `«${label(removing)}» دیگر نمی‌تواند وارد پنل شود (حسابش به مشتری عادی برمی‌گردد).` : ""}
        confirmLabel="حذف از تیم"
        tone="danger"
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const m = removing;
          setRemoving(null);
          if (m) await run(`/api/admin/team/${encodeURIComponent(m.phone)}`, { method: "DELETE" }, "حذف شد");
        }}
      />
      <p className="adm-field-hint adm-team-count">{fa(team.length)} عضو</p>
    </div>
  );
}
