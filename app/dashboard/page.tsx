import Link from "next/link";
import { DualDate } from "@/components/DualDate";
import { Col, ColLink, Duo, Empty, Sar, Start, Two } from "@/components/office";
import { currentOffice, officeContext } from "@/lib/dal";
import { T, type MessageKey } from "@/lib/i18n";
import { FREE_CONTRACT_LIMIT } from "@/lib/offices";
import { addDays, riyadhDay } from "@/lib/office/context";
import { buildingText, unitText, type Both } from "@/lib/office/labels";
import { listBuildings, listContracts, listInstallments, listUnits } from "@/lib/office/properties";
import { badges, listRequests, listTasks } from "@/lib/office/work";

const MAX_NEXT = 7;

export default function DashboardPage() {
  return (
    // The page frame is static; the signed-in part streams in once the session is checked.
      <OfficeOverview />
  );
}

async function OfficeOverview() {
  const { member, data } = await currentOffice();
  const { db, ctx } = await officeContext();
  const [office, units, contracts, installments, counts, buildings, tasks, requests] = await Promise.all([
    data.office(), listUnits(db, ctx), listContracts(db, ctx), listInstallments(db, ctx), badges(db, ctx), listBuildings(db, ctx), listTasks(db, ctx), listRequests(db, ctx),
  ]);
  const day = riyadhDay();
  const taken = new Set(contracts.filter((c) => c.startDate <= day && c.endDate >= day).map((c) => c.unitId));
  const occupied = taken.size;
  const ending = contracts.filter((c) => !c.replaced && c.endDate >= day && c.endDate <= addDays(day, 60));
  const rent = installments.filter((i) => i.dueDate.slice(0, 7) === day.slice(0, 7)).reduce((n, i) => n + Number(i.amount), 0);
  const todo: { k: MessageKey; n: number; href: string }[] = [
    { k: "overview.newRequests" as const, n: counts.requests, href: "/dashboard/maintenance" },
    { k: "overview.unread" as const, n: counts.messages, href: "/dashboard/messages" },
    { k: "overview.approvals" as const, n: counts.approvals, href: "/dashboard/money" },
    { k: "overview.tasks" as const, n: counts.tasks, href: "/dashboard/maintenance" },
    { k: "overview.ending" as const, n: ending.length, href: "/dashboard/contracts" },
  ].filter((t) => t.n > 0);

  // Everything on the calendar in the next 7 days, today included, whatever its kind.
  type Next = { id: string; k: MessageKey; date: string; title: string; place?: Both; amount?: string; href: string };
  const ahead = ([
    ...installments.map((i) => ({ id: i.id, k: "next.rent", date: i.dueDate, title: i.tenantName, place: unitText(i), amount: i.amount, href: `/dashboard/contracts/${i.contractId}` })),
    ...contracts.filter((c) => !c.replaced).map((c) => ({ id: `end-${c.id}`, k: "next.end", date: c.endDate, title: c.tenantName, place: unitText(c), href: `/dashboard/contracts/${c.id}` })),
    ...tasks.filter((t) => !t.doneAt).map((t) => ({ id: t.id, k: "next.task", date: t.dueDate, title: t.title, href: "/dashboard/maintenance" })),
    ...requests.filter((r) => r.scheduledFor && r.status !== "done" && r.status !== "cancelled").map((r) => ({ id: r.id, k: "next.visit", date: r.scheduledFor!, title: r.description, place: unitText(r), href: `/dashboard/maintenance/${r.id}` })),
  ] as Next[]).filter((n) => n.date >= day).sort((a, b) => a.date.localeCompare(b.date));
  const week = ahead.filter((n) => n.date <= addDays(day, 6));
  const next = week.slice(0, MAX_NEXT);
  const later = week.length === 0 ? ahead[0] : undefined;
  const quick: { k: MessageKey; href: string }[] = [
    { k: "quick.request", href: "/dashboard/maintenance?add=request" },
    { k: "quick.task", href: "/dashboard/maintenance?add=task" },
    { k: "quick.cost", href: "/dashboard/money?add=cost" },
    { k: "quick.announce", href: "/dashboard/messages?add=announcement" },
  ];

  return (
    <>
      <div className="dash-top">
        <div>
          <p className="dash-eyebrow">
            {office?.name} · <T k={member.role === "admin" ? "dashboard.role.admin" : "dashboard.role.staff"} />
          </p>
          <h1>
            <T k="dashboard.welcome" vars={{ name: member.name }} />
          </h1>
        </div>
        {!member.scope && units.length > 0 && (
          <Link href="/dashboard/import" className="btn btn-quiet">
            <T k="dashboard.import" />
          </Link>
        )}
      </div>

      {units.length === 0 && (
        <Duo tint="contracts">
          <Col title="overview.start" lede="overview.startLede">
            {!member.scope && <ColLink href="/dashboard/import" k="nav.import" />}
            <Start k="con.none" steps={["con.how1", "con.how2", "con.how3"]} />
            {!member.scope && <p className="col-foot"><Link href="/dashboard/buildings" className="dash-link"><T k="overview.byHand" /></Link></p>}
          </Col>
        </Duo>
      )}

      {units.length > 0 && <div className="dash-stats">
        <div className="dash-card">
          <h2><T k="overview.occupied" /></h2>
          <p className="dash-big"><bdi>{units.length ? Math.round((occupied / units.length) * 100) : 0}%</bdi></p>
          <p className="dash-muted"><T k="overview.occupiedOf" vars={{ n: String(occupied), total: String(units.length) }} /></p>
        </div>
        <div className="dash-card">
          <h2><T k="overview.rentMonth" /></h2>
          <p className="dash-big"><Sar n={rent} /></p>
          <p className="dash-muted"><Link href="/dashboard/money" className="dash-link"><T k="rent.next12" /></Link></p>
        </div>
        <div className="dash-card">
          <h2><T k="dashboard.contracts" /></h2>
          <p className="dash-big">{contracts.length}</p>
          <p className="dash-muted">
            {office?.paid ? <T k="dashboard.paidPlan" /> : <T k="dashboard.freeLeft" vars={{ used: String(contracts.length), limit: String(FREE_CONTRACT_LIMIT) }} />}{" "}
            {!office?.paid && member.role === "admin" && <Link href="/dashboard/billing" className="dash-link"><T k="dashboard.upgrade" /></Link>}
          </p>
        </div>
      </div>}

      {(units.length > 0 || todo.length > 0) && (
        <Duo tint="money">
          <div className="col-stack">
            <Col title="overview.today">
              {todo.length ? (
                <ul className="todo">
                  {todo.map((t) => (
                    <li key={t.k}>
                      <Link href={t.href}><b>{t.n}</b><span><T k={t.k} /></span><i className="chev" aria-hidden="true" /></Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="clear">
                  <i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5.5 12.5 4.2 4.2 8.8-9.2" /></svg></i>
                  <p><b><T k="overview.clear" /></b><T k="overview.clearBody" /></p>
                </div>
              )}
            </Col>
            <Col title="overview.quick">
              <ul className="quick">
                {quick.map((q) => <li key={q.k}><Link href={q.href} className="btn btn-quiet"><T k={q.k} /></Link></li>)}
              </ul>
            </Col>
            {buildings.length > 0 && (
              <Col title="nav.buildings">
                <ul className="rows">
                  {buildings.slice(0, 5).map((b) => {
                    const own = units.filter((u) => u.buildingId === b.id);
                    const full = own.filter((u) => taken.has(u.id)).length;
                    return (
                      <li key={b.id}>
                        <Link href={`/dashboard/buildings/${b.id}`} className="row">
                          <span className="row-main"><b><Two t={buildingText(b)} /></b></span>
                          <span className="row-side occ">
                            <span className="bar" aria-hidden="true"><i style={{ inlineSize: `${own.length ? (full / own.length) * 100 : 0}%` }} /></span>
                            <small><T k="bld.occupancy" vars={{ n: String(full), total: String(own.length) }} /></small>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Col>
            )}
          </div>
          {contracts.length === 0 && week.length === 0 ? (
          <Col title="overview.start" lede="overview.startLede">
            {!member.scope && <ColLink href="/dashboard/import" k="nav.import" />}
            <Start k="con.none" steps={["con.how1", "con.how2", "con.how3"]} />
          </Col>
          ) : (
          <Col title="overview.next" lede="overview.nextLede">
            {next.length === 0 && <Empty k="overview.nextNone" />}
            <ul className="rows">
              {next.map((n) => (
                <li key={n.id}>
                  <Link href={n.href} className="row">
                    <span className="row-main">
                      <small><DualDate iso={n.date} /></small>
                      <b>{n.title}</b>
                      <small><T k={n.k} />{n.place && <> · <Two t={n.place} /></>}{n.amount && <> · <Sar n={n.amount} /></>}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {week.length > next.length && <p className="col-foot"><T k="overview.nextMore" vars={{ n: String(week.length - next.length) }} /></p>}
            {later && (
              <p className="col-foot"><T k="overview.nextLater" /> <Link href={later.href} className="dash-link">{later.title}</Link> · <T k={later.k} /> · <DualDate iso={later.date} /></p>
            )}
          </Col>
          )}
        </Duo>
      )}
    </>
  );
}
