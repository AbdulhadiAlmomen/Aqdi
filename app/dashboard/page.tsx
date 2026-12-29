import Link from "next/link";
import { Suspense } from "react";
import { DualDate } from "@/components/DualDate";
import { Sar, Section, Status, Two } from "@/components/office";
import { currentOffice, officeContext } from "@/lib/dal";
import { T, type MessageKey } from "@/lib/i18n";
import { FREE_CONTRACT_LIMIT } from "@/lib/offices";
import { addDays, riyadhDay } from "@/lib/office/context";
import { buildingText, unitText } from "@/lib/office/labels";
import { listContracts, listInstallments, listUnits } from "@/lib/office/properties";
import { badges, listRequests, listTasks } from "@/lib/office/work";

export default function DashboardPage() {
  return (
    // The page frame is static; the signed-in part streams in once the session is checked.
    <Suspense fallback={<p className="dash-loading"><T k="dashboard.loading" /></p>}>
      <OfficeOverview />
    </Suspense>
  );
}

async function OfficeOverview() {
  const { member, data } = await currentOffice();
  const { db, ctx } = await officeContext();
  const [office, units, contracts, installments, requests, tasks, counts] = await Promise.all([
    data.office(), listUnits(db, ctx), listContracts(db, ctx), listInstallments(db, ctx), listRequests(db, ctx), listTasks(db, ctx), badges(db, ctx),
  ]);
  const day = riyadhDay();
  const occupied = new Set(contracts.filter((c) => c.startDate <= day && c.endDate >= day).map((c) => c.unitId)).size;
  const ending = contracts.filter((c) => !c.replaced && c.endDate >= day && c.endDate <= addDays(day, 60));
  const rent = installments.filter((i) => i.dueDate.slice(0, 7) === day.slice(0, 7)).reduce((n, i) => n + Number(i.amount), 0);
  const open = requests.filter((r) => r.status !== "done" && r.status !== "cancelled");
  const todo: { k: MessageKey; n: number; href: string }[] = [
    { k: "overview.newRequests" as const, n: counts.requests, href: "/dashboard/maintenance" },
    { k: "overview.unread" as const, n: counts.messages, href: "/dashboard/messages" },
    { k: "overview.approvals" as const, n: counts.approvals, href: "/dashboard/owners" },
    { k: "overview.tasks" as const, n: counts.tasks, href: "/dashboard/tasks" },
    { k: "overview.ending" as const, n: ending.length, href: "/dashboard/renewals" },
  ].filter((t) => t.n > 0);
  const nextTasks = tasks.filter((t) => !t.doneAt).slice(0, 5);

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
        {!member.scope && (
          <Link href="/dashboard/import" className="btn btn-primary">
            <T k="dashboard.import" />
          </Link>
        )}
      </div>

      {units.length === 0 && (
        <section className="dash-card dash-next">
          <p>
            <T k="dashboard.empty" />
          </p>
        </section>
      )}

      <div className="dash-stats">
        <div className="dash-card">
          <h2><T k="overview.occupied" /></h2>
          <p className="dash-big"><bdi>{units.length ? Math.round((occupied / units.length) * 100) : 0}%</bdi></p>
          <p className="dash-muted"><T k="overview.occupiedOf" vars={{ n: String(occupied), total: String(units.length) }} /></p>
        </div>
        <div className="dash-card">
          <h2><T k="overview.rentMonth" /></h2>
          <p className="dash-big"><Sar n={rent} /></p>
          <p className="dash-muted"><Link href="/dashboard/rent" className="dash-link"><T k="rent.next12" /></Link></p>
        </div>
        <div className="dash-card">
          <h2><T k="dashboard.contracts" /></h2>
          <p className="dash-big">{contracts.length}</p>
          <p className="dash-muted">
            {office?.paid ? <T k="dashboard.paidPlan" /> : <T k="dashboard.freeLeft" vars={{ used: String(contracts.length), limit: String(FREE_CONTRACT_LIMIT) }} />}{" "}
            {!office?.paid && member.role === "admin" && <Link href="/dashboard/billing" className="dash-link"><T k="dashboard.upgrade" /></Link>}
          </p>
        </div>
      </div>

      <Section title="overview.today">
        {todo.length ? (
          <ul className="todo">
            {todo.map((t) => (
              <li key={t.k}>
                <Link href={t.href}><b>{t.n}</b><span><T k={t.k} /></span></Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="op-empty"><T k="overview.clear" /></p>
        )}
      </Section>

      <div className="dash-grid dash-section">
        <div className="dash-card">
          <h2><T k="overview.openRequests" /></h2>
          <ul className="mini">
            {open.slice(0, 5).map((r) => (
              <li key={r.id}>
                <Link href={`/dashboard/maintenance/${r.id}`}>
                  <span>{r.description}<small><Two t={unitText(r)} /> · <Two t={buildingText(r)} /></small></span>
                  <Status k={`req.st.${r.status}`} value={r.status} />
                </Link>
              </li>
            ))}
          </ul>
          {!open.length && <p className="dash-muted"><T k="req.empty" /></p>}
        </div>
        <div className="dash-card">
          <h2><T k="nav.tasks" /></h2>
          <ul className="mini">
            {nextTasks.map((t) => (
              <li key={t.id}>
                <Link href="/dashboard/tasks">
                  <span>{t.title}<small><DualDate iso={t.dueDate} /></small></span>
                  {t.dueDate < day && <span className="st st-bad"><T k="task.late" /></span>}
                </Link>
              </li>
            ))}
          </ul>
          {!nextTasks.length && <p className="dash-muted"><T k="task.empty" /></p>}
        </div>
      </div>
    </>
  );
}
