"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { Info, LogOut, Menu, X } from "lucide-react";
import { TEAM_ROLE_LABEL, type AdminSection } from "@/lib/roles";
import type { AdminState } from "@/lib/admin-state";
import { SECTIONS, visibleGroups } from "./sections";

export function AdminShell({
  state,
  active,
  onNavigate,
  children,
}: {
  state: AdminState;
  active: AdminSection;
  onNavigate: (id: AdminSection) => void;
  children: React.ReactNode;
}) {
  const [navOpen, setNavOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const name = state.me.name.trim() || "مدیر";
  const roleLabel = TEAM_ROLE_LABEL[state.me.role].split("—")[0].trim();
  const title = SECTIONS.find((s) => s.id === active)?.label || "";

  useEffect(() => {
    if (!navOpen) return;
    closeRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setNavOpen(false);
        toggleRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navOpen]);

  function go(id: AdminSection) {
    onNavigate(id);
    setNavOpen(false);
  }

  return (
    <div className={`adm-shell${navOpen ? " nav-open" : ""}`}>
      <div className="adm-shell-backdrop" onClick={() => setNavOpen(false)} aria-hidden />
      <aside className="adm-sidebar" id="adm-sidebar" aria-label="منوی پنل">
        <div className="adm-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" />
          <div className="adm-brand-text">
            <b>{state.settings.brand.name}</b>
            <span>پنل مدیریت</span>
          </div>
          <button ref={closeRef} type="button" className="adm-sidebar-close" onClick={() => setNavOpen(false)} aria-label="بستن منو">
            <X size={18} />
          </button>
        </div>
        <nav className="adm-sidebar-scroll">
          {visibleGroups(state.sections).map((g) => (
            <div className="adm-nav-group" key={g.group}>
              <div className="adm-nav-label">{g.group}</div>
              {g.items.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`adm-nav-btn${active === id ? " active" : ""}`}
                  aria-current={active === id ? "page" : undefined}
                  onClick={() => go(id)}
                >
                  <Icon aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="adm-sidebar-foot">
          <div className="adm-mini-profile">
            <span className="adm-mini-avatar" aria-hidden>
              {name.charAt(0)}
            </span>
            <div className="adm-mini-profile-text">
              <b>{name}</b>
              <span>{roleLabel}</span>
            </div>
            <button type="button" className="adm-logout" onClick={() => void signOut({ callbackUrl: "/" })} aria-label="خروج">
              <LogOut aria-hidden />
            </button>
          </div>
        </div>
      </aside>

      <div className="adm-main">
        {state.settings.features.maintenance ? (
          <div className="adm-maintenance-banner" role="status">
            <Info aria-hidden /> حالت تعمیر فعال است — فروشگاه برای مشتریان قابل خرید نیست.
          </div>
        ) : null}
        <header className="adm-topbar">
          <button
            ref={toggleRef}
            type="button"
            className="adm-menu-toggle"
            onClick={() => setNavOpen(true)}
            aria-label="باز کردن منو"
            aria-controls="adm-sidebar"
            aria-expanded={navOpen}
          >
            <Menu aria-hidden />
          </button>
          <span className="adm-topbar-title">{title}</span>
          <span className="adm-topbar-spacer" />
          <div className="adm-profile-chip">
            <span className="name">{name}</span>
            <span className="role">{roleLabel}</span>
          </div>
        </header>
        <main className="adm-viewport">{children}</main>
      </div>
    </div>
  );
}
