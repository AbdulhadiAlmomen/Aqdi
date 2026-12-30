"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { T, type MessageKey } from "@/lib/i18n";

export type Badges = Record<"requests" | "messages" | "approvals" | "tasks", number>;
type Section = { id: string; k: MessageKey; href: string; also: string[]; badges: (keyof Badges)[]; icon: ReactNode };

// Eight pages, one per question an office asks. Related lists share a page, side by side. `also`
// holds pages reached from inside a section. Each section has its own color ([data-tint] in globals.css).
const SECTIONS: Section[] = [
  { id: "home", k: "nav.overview", href: "/dashboard", also: [], badges: [], icon: <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" /> },
  { id: "work", k: "nav.work", href: "/dashboard/maintenance", also: [], badges: ["requests", "tasks"], icon: <path d="M14.5 6.5a4 4 0 0 1 5-1l-2.6 2.6 1 2 2 1L22 8.6a4 4 0 0 1-5.6 4.6L9 20.5a2.1 2.1 0 0 1-3-3l7.3-7.4a4 4 0 0 1 1.2-3.6z" transform="translate(-1.5 -1)" /> },
  { id: "messages", k: "nav.messages", href: "/dashboard/messages", also: [], badges: ["messages"], icon: <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4.5 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 9h8M8 12h5" /> },
  { id: "properties", k: "nav.properties", href: "/dashboard/buildings", also: [], badges: [], icon: <path d="M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M14 10h4a1 1 0 0 1 1 1v9M3 20h18M8 8h3M8 12h3M8 16h3" /> },
  { id: "contracts", k: "nav.contracts", href: "/dashboard/contracts", also: ["/dashboard/import"], badges: [], icon: <path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5zM14 3.5V8h4M9 12h6M9 16h4" /> },
  { id: "tenants", k: "nav.tenants", href: "/dashboard/tenants", also: [], badges: [], icon: <path d="M9 11.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5zM3 19c.5-3.2 2.8-5 6-5s5.5 1.8 6 5M16 5.3a3 3 0 0 1 0 5.9M17.5 14.3c2 .6 3.2 2.3 3.5 4.7" /> },
  { id: "money", k: "nav.money", href: "/dashboard/money", also: ["/dashboard/reports"], badges: ["approvals"], icon: <path d="M4 7a1 1 0 0 1 1-1h13v3M4 7v11a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2zM16 14h.01" /> },
  { id: "settings", k: "nav.settings", href: "/dashboard/settings", also: ["/dashboard/billing"], badges: [], icon: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" /> },
];

const HOME = SECTIONS[0].icon, WORK = SECTIONS[1].icon, CHAT = SECTIONS[2].icon, FILE = SECTIONS[4].icon, MONEY = SECTIONS[6].icon;

export function DashNav({ admin, badges }: { admin: boolean; badges: Badges }) {
  return <SideNav root="/dashboard" items={SECTIONS.map((s) => ({ ...s, tint: s.id, n: s.badges.reduce((sum, b) => sum + (admin || b !== "approvals" ? badges[b] : 0), 0) }))} />;
}

// The tenant's side: the same panel, with their own five pages.
export function TenantNav({ token, unread }: { token: string; unread: number }) {
  const root = `/t/${token}`;
  return (
    <SideNav
      root={root}
      items={[
        { tint: "home", k: "nav.overview", href: root, icon: HOME },
        { tint: "work", k: "portal.navRequests", href: `${root}/requests`, icon: WORK },
        { tint: "messages", k: "nav.messages", href: `${root}/messages`, icon: CHAT, n: unread },
        { tint: "money", k: "portal.navPayments", href: `${root}/payments`, icon: MONEY },
        { tint: "contracts", k: "portal.navFiles", href: `${root}/files`, icon: FILE },
      ]}
    />
  );
}

type Item = { tint: string; k: MessageKey; href: string; also?: string[]; n?: number; icon: ReactNode };

function SideNav({ root, items }: { root: string; items: Item[] }) {
  const path = usePathname();
  // The clicked section lights up at once, while the current page stays until the next one is ready.
  const [clicked, setClicked] = useState<{ from: string; href: string } | null>(null);
  const shown = clicked?.from === path ? clicked.href : path;
  const under = (href: string) => shown === href || (href !== root && shown.startsWith(`${href}/`));
  const current = items.find((s) => [s.href, ...(s.also ?? [])].some(under))?.href;
  const active = useRef<HTMLAnchorElement>(null);
  // On a phone the sections are one scrolling row: keep the current one in view.
  useEffect(() => {
    const row = active.current?.closest<HTMLElement>("ul");
    if (row && row.scrollWidth > row.clientWidth) active.current!.scrollIntoView({ inline: "center", block: "nearest" });
  }, [current]);
  return (
    <ul>
      {items.map((s) => (
          <li key={s.href}>
            <Link
              href={s.href}
              ref={s.href === current ? active : undefined}
              className="side-link"
              data-tint={s.tint}
              aria-current={s.href === current ? "page" : undefined}
              onClick={(e) => !(e.metaKey || e.ctrlKey || e.shiftKey) && setClicked({ from: path, href: s.href })}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{s.icon}</svg>
              <span><T k={s.k} /></span>
              {!!s.n && <small>{s.n}</small>}
            </Link>
          </li>
      ))}
    </ul>
  );
}
