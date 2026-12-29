"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { T, type MessageKey } from "@/lib/i18n";

type Item = { k: MessageKey; href: string; badge?: "requests" | "messages" | "approvals" | "tasks"; admin?: boolean };
export type Badges = Record<NonNullable<Item["badge"]>, number>;

const GROUPS: { k: MessageKey; items: Item[] }[] = [
  {
    k: "nav.group.work",
    items: [
      { k: "nav.overview", href: "/dashboard" },
      { k: "nav.maintenance", href: "/dashboard/maintenance", badge: "requests" },
      { k: "nav.tasks", href: "/dashboard/tasks", badge: "tasks" },
      { k: "nav.messages", href: "/dashboard/messages", badge: "messages" },
      { k: "nav.renewals", href: "/dashboard/renewals" },
    ],
  },
  {
    k: "nav.group.property",
    items: [
      { k: "nav.import", href: "/dashboard/import" },
      { k: "nav.buildings", href: "/dashboard/buildings" },
      { k: "nav.contracts", href: "/dashboard/contracts" },
      { k: "nav.tenants", href: "/dashboard/tenants" },
      { k: "nav.owners", href: "/dashboard/owners", badge: "approvals", admin: true },
      { k: "nav.documents", href: "/dashboard/documents" },
    ],
  },
  {
    k: "nav.group.money",
    items: [
      { k: "nav.rent", href: "/dashboard/rent" },
      { k: "nav.services", href: "/dashboard/costs" },
      { k: "nav.reports", href: "/dashboard/reports", admin: true },
    ],
  },
  {
    k: "nav.group.account",
    items: [
      { k: "nav.billing", href: "/dashboard/billing", admin: true },
      { k: "nav.team", href: "/dashboard/team", admin: true },
      { k: "nav.settings", href: "/dashboard/settings" },
    ],
  },
];

export function DashNav({ admin, badges }: { admin: boolean; badges?: Badges }) {
  const path = usePathname();
  const here = (href: string) => (href === "/dashboard" ? path === href : path.startsWith(href));
  return (
    <aside className="side-nav" role="navigation" aria-label="Aqdi">
      {GROUPS.map((g) => (
        <div key={g.k} className="side-group">
          <p className="side-group-title">
            <T k={g.k} />
          </p>
          <ul>
            {g.items
              .filter((i) => admin || !i.admin)
              .map((item) => (
                <li key={item.k}>
                  <Link href={item.href} className="side-link" aria-current={here(item.href) ? "page" : undefined}>
                    <T k={item.k} />
                    {item.badge && !!badges?.[item.badge] && <small>{badges[item.badge]}</small>}
                  </Link>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </aside>
  );
}
