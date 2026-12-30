import Link from "next/link";
import type { ReactNode } from "react";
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
      <span lang="ar">{name(first, "ar-SA-u-ca-gregory-nu-latn", my)}<span className="hj"> · {hijri("ar-SA-u-ca-islamic-umalqura")}</span></span>
      <span lang="en">{name(first, "en-GB", my)}<span className="hj"> · {hijri("en-u-ca-islamic-umalqura")}</span></span>
    </>
  );
}

// Page title, with a way back when the page isn't in the sidebar, and one action beside it.
export const PageHead = ({ title, back, action }: { title: MessageKey; back?: { href: string; k: MessageKey }; action?: ReactNode }) => (
  <header className="page-head">
    <div>
      {back && <p className="back"><Link href={back.href}><T k={back.k} /></Link></p>}
      <h1><T k={title} /></h1>
    </div>
    {action}
  </header>
);

// Two related panels next to each other (one under the other when there's no room). `tint` is the
// section's color from the sidebar.
export const Duo = ({ tint, children }: { tint?: string; children: ReactNode }) => <div className="duo" data-tint={tint}>{children}</div>;

// A white panel: its title, one line on what it's for, then the list. The first "add" button
// inside moves up beside the title: see .col in globals.css.
export const Col = ({ title, lede, count, children }: { title: MessageKey; lede?: MessageKey; count?: number; children: ReactNode }) => (
  <section className="col">
    <h2 className="dash-h2"><T k={title} />{!!count && <span className="sec-count">{count}</span>}</h2>
    {lede && <p className="col-lede"><T k={lede} /></p>}
    {children}
  </section>
);

// The one button of a panel that leads to another page instead of opening a form.
export const ColLink = ({ href, k }: { href: string; k: MessageKey }) => (
  <p className="page-action"><Link href={href} className="btn btn-primary btn-sm"><T k={k} /></Link></p>
);

// An empty list explains itself: what to do here and what happens next, before any click.
export const Start = ({ k, steps }: { k: MessageKey; steps: MessageKey[] }) => (
  <div className="start">
    <h3><T k={k} /></h3>
    <ol>{steps.map((s) => <li key={s}><T k={s} /></li>)}</ol>
  </div>
);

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
      <summary className={quiet ? "reveal-link" : "btn btn-primary btn-sm"}>
        <span className="when-shut"><T k={label} /></span>
        <span className="when-open"><T k="common.close" /></span>
      </summary>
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
