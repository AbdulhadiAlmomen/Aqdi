import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { DualDate } from "@/components/DualDate";
import { T, type MessageKey } from "@/lib/i18n";
import { riyadhDay } from "@/lib/office/context";
import type { Both } from "@/lib/office/labels";

const SAR = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
// Isolated left to right, so a minus stays in front of its number in Arabic too.
export const money = (n: number | string) => (Number(n) < 0 ? `\u2066${SAR.format(Number(n))}\u2069` : SAR.format(Number(n) || 0));
export const EJAR_URL = "https://www.ejar.sa";

export const Two = ({ t }: { t: Both }) => (
  <>
    <span lang="ar">{t.ar}</span>
    <span lang="en">{t.en}</span>
  </>
);

export const Sar = ({ n }: { n: number | string }) => <bdi><T k="currency" vars={{ amount: money(n) }} /></bdi>;
export const Day = ({ at }: { at: Date }) => <DualDate iso={riyadhDay(at)} />;

// "10 Jan 2027"-style month heading in both calendars: the Hijri months it covers, then the Gregorian one.
export function MonthName({ month }: { month: string }) {
  const first = new Date(`${month}-01T00:00:00Z`);
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  const name = (d: Date, locale: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...opts }).format(d);
  const hijri = (locale: string) => [...new Set([first, last].map((d) => name(d, locale, { month: "long" })))].join(" / ");
  const my = { month: "long", year: "numeric" } as const;
  return (
    <>
      <span lang="ar">{hijri("ar-SA-u-ca-islamic-umalqura")} · {name(first, "ar-SA-u-ca-gregory-nu-latn", my)}م</span>
      <span lang="en">{hijri("en-u-ca-islamic-umalqura")} · {name(first, "en-GB", my)}</span>
    </>
  );
}

// Every office page: its title is static, the signed-in part streams in.
export function OfficePage({ title, lede, children }: { title: MessageKey; lede?: MessageKey; children: ReactNode }) {
  return (
    <>
      <h1><T k={title} /></h1>
      {lede && <p className="dash-lede"><T k={lede} /></p>}
      <Suspense fallback={<p className="dash-loading"><T k="dashboard.loading" /></p>}>{children}</Suspense>
    </>
  );
}

export function Section({ title, count, children, action }: { title: MessageKey; count?: number; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="dash-section">
      <div className="sec-head">
        <h2 className="dash-h2">
          <T k={title} />
          {count !== undefined && <span className="sec-count">{count}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export const Empty = ({ k }: { k: MessageKey }) => <p className="op-empty"><T k={k} /></p>;

// A button that opens a form in place. Plain <details>: works before any script loads.
export function Reveal({ label, children, quiet, open }: { label: MessageKey; children: ReactNode; quiet?: boolean; open?: boolean }) {
  return (
    <details className={`reveal${quiet ? " is-quiet" : ""}`} open={open}>
      <summary className={quiet ? "reveal-link" : "btn btn-primary btn-sm"}><T k={label} /></summary>
      <div className="reveal-body">{children}</div>
    </details>
  );
}

export function Field({ label, children, optional, hint, wide }: { label: MessageKey; children: ReactNode; optional?: boolean; hint?: MessageKey; wide?: boolean }) {
  return (
    <label className={`form-field${wide ? " is-wide" : ""}`}>
      <span className="form-label">
        <T k={label} />
        {optional && <small> (<T k="common.optional" />)</small>}
      </span>
      {children}
      {hint && <small className="form-hint"><T k={hint} /></small>}
    </label>
  );
}

const TONE: Record<string, string> = {
  new: "warn", pending: "warn", ending: "warn", sent: "warn", assigned: "info", in_progress: "info", upcoming: "info", logged: "calm",
  done: "good", approved: "good", active: "good", accepted: "good", rejected: "bad", declined: "bad", ended: "calm", cancelled: "calm", withdrawn: "calm", vacant: "calm",
};
export const Status = ({ k, value }: { k: MessageKey; value: string }) => <span className={`st st-${TONE[value] ?? "calm"}`}><T k={k} /></span>;

export function Tabs({ items, current }: { items: { href: string; label: ReactNode; value: string }[]; current: string }) {
  return (
    <div className="tabs">
      {items.map((i) => (
        <Link key={i.value} href={i.href} aria-current={i.value === current ? "true" : undefined}>{i.label}</Link>
      ))}
    </div>
  );
}

export const EjarLink = () => (
  <a className="btn btn-quiet btn-sm" href={EJAR_URL} target="_blank" rel="noopener noreferrer"><T k="con.openEjar" /></a>
);
