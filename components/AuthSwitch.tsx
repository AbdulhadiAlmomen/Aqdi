import Link from "next/link";
import { T } from "@/lib/i18n";

// The first choice on the account pages: who is logging in.
const SIDES = [
  { id: "office", href: "/login", k: "tlogin.office", icon: <path d="M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M14 10h4a1 1 0 0 1 1 1v9M3 20h18M8 8h3M8 12h3M8 16h3" /> },
  { id: "tenant", href: "/login/tenant", k: "tlogin.tenant", icon: <path d="M4 11.5 12 5l8 6.5M6 10v9.5h12V10M10 19.5V14h4v5.5" /> },
] as const;

export const AuthSwitch = ({ current }: { current: "office" | "tenant" }) => (
  <div className="auth-switch">
    {SIDES.map((s) => (
      <Link key={s.id} href={s.href} aria-current={s.id === current ? "true" : undefined}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{s.icon}</svg>
        <T k={s.k} />
      </Link>
    ))}
  </div>
);
