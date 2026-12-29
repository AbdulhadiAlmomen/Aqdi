"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { T, type MessageKey } from "@/lib/i18n";

export type Badges = Record<"requests" | "messages" | "approvals" | "tasks", number>;
type Tab = { k: MessageKey; href: string; badge?: keyof Badges; admin?: boolean };
type Section = { id: string; k: MessageKey; icon: ReactNode; tabs: Tab[]; also?: string };

// Eight sections, one per question an office asks. Pages that belong together are tabs inside a
// section, so the sidebar holds nothing but links. Each section has one color (see [data-tint] in
// globals.css), repeated on its page title, so people can tell where they are at a glance.
const D = "/dashboard";
const SECTIONS: Section[] = [
  { id: "home", k: "nav.overview", icon: <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" />, tabs: [{ k: "nav.overview", href: D }] },
  {
    id: "work", k: "nav.work", icon: <path d="M14.5 6.5a4 4 0 0 1 5-1l-2.6 2.6 1 2 2 1L22 8.6a4 4 0 0 1-5.6 4.6L9 20.5a2.1 2.1 0 0 1-3-3l7.3-7.4a4 4 0 0 1 1.2-3.6z" transform="translate(-1.5 -1)" />,
    tabs: [{ k: "nav.maintenance", href: `${D}/maintenance`, badge: "requests" }, { k: "nav.tasks", href: `${D}/tasks`, badge: "tasks" }],
  },
  { id: "messages", k: "nav.messages", icon: <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4.5 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 9h8M8 12h5" />, tabs: [{ k: "nav.messages", href: `${D}/messages`, badge: "messages" }] },
  {
    id: "properties", k: "nav.properties", icon: <path d="M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M14 10h4a1 1 0 0 1 1 1v9M3 20h18M8 8h3M8 12h3M8 16h3" />,
    tabs: [{ k: "nav.buildings", href: `${D}/buildings` }, { k: "nav.owners", href: `${D}/owners`, admin: true }],
  },
  {
    id: "contracts", k: "nav.contracts", icon: <path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5zM14 3.5V8h4M9 12h6M9 16h4" />, also: `${D}/import`,
    tabs: [{ k: "overview.allContracts", href: `${D}/contracts` }, { k: "nav.renewals", href: `${D}/renewals` }, { k: "nav.documents", href: `${D}/documents` }],
  },
  { id: "tenants", k: "nav.tenants", icon: <path d="M9 11.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5zM3 19c.5-3.2 2.8-5 6-5s5.5 1.8 6 5M16 5.3a3 3 0 0 1 0 5.9M17.5 14.3c2 .6 3.2 2.3 3.5 4.7" />, tabs: [{ k: "nav.tenants", href: `${D}/tenants` }] },
  {
    id: "money", k: "nav.money", icon: <path d="M4 7a1 1 0 0 1 1-1h13v3M4 7v11a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2zM16 14h.01" />,
    tabs: [{ k: "nav.rent", href: `${D}/rent` }, { k: "nav.services", href: `${D}/costs`, badge: "approvals" }, { k: "nav.reports", href: `${D}/reports`, admin: true }],
  },
  {
    id: "settings", k: "nav.settings", icon: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
    tabs: [{ k: "nav.general", href: `${D}/settings` }, { k: "nav.team", href: `${D}/team`, admin: true }, { k: "nav.billing", href: `${D}/billing`, admin: true }],
  },
];

const under = (path: string, href: string) => (href === D ? path === D : path === href || path.startsWith(`${href}/`));
const sectionOf = (path: string) => SECTIONS.find((s) => s.tabs.some((t) => under(path, t.href)) || (s.also && under(path, s.also)));

const Icon = ({ s }: { s: Section }) => (
  <span className="tile" data-tint={s.id} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{s.icon}</svg>
  </span>
);

export function DashNav({ admin, badges }: { admin: boolean; badges: Badges }) {
  const current = sectionOf(usePathname());
  const active = useRef<HTMLAnchorElement>(null);
  // On a phone the sections are one scrolling row: keep the current one in view.
  useEffect(() => {
    const row = active.current?.closest<HTMLElement>(".side-nav");
    if (row && row.scrollWidth > row.clientWidth) active.current!.scrollIntoView({ inline: "center", block: "nearest" });
  }, [current]);
  return (
    <aside className="side-nav" role="navigation" aria-label="Aqdi">
      <ul>
        {SECTIONS.map((s) => {
          const n = s.tabs.reduce((sum, t) => sum + (t.badge && (admin || t.badge !== "approvals") ? badges[t.badge] : 0), 0);
          return (
            <li key={s.id}>
              <Link href={s.tabs[0].href} ref={s === current ? active : undefined} className="side-link" aria-current={s === current ? "page" : undefined}>
                <Icon s={s} />
                <span><T k={s.k} /></span>
                {n > 0 && <small>{n}</small>}
              </Link>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

// The page's title and the section's tabs. A single contract, tenant or request has its own title.
export function SectionHead({ admin, badges }: { admin: boolean; badges: Badges }) {
  const path = usePathname();
  const s = sectionOf(path);
  if (!s || s.id === "home" || !s.tabs.some((t) => t.href === path)) return null;
  const tabs = s.tabs.filter((t) => admin || !t.admin);
  return (
    <header className="page-head">
      <h1><Icon s={s} /><T k={s.k} /></h1>
      {tabs.length > 1 && (
        <div className="sec-tabs">
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} aria-current={t.href === path ? "page" : undefined}>
              <T k={t.k} />
              {t.badge && (admin || t.badge !== "approvals") && badges[t.badge] > 0 && <small>{badges[t.badge]}</small>}
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}
