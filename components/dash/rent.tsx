import Link from "next/link";
import { DualDate } from "@/components/DualDate";
import { EjarLink, Empty, MonthName, Reveal, Sar, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { buildingText, unitText } from "@/lib/office/labels";
import { earlierRent, expectedRent } from "@/lib/office/reports";

function DueList({ rows }: { rows: Awaited<ReturnType<typeof earlierRent>> }) {
  return (
    <ul className="mini">
      {rows.map((d) => (
        <li key={d.id}>
          <Link href={`/dashboard/contracts/${d.contractId}`}>
            <span>{d.tenantName}<small><Two t={unitText(d)} />, <Two t={buildingText(d)} /> · <DualDate iso={d.dueDate} /></small></span>
            <b><Sar n={d.amount} /></b>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export async function Rent() {
  const { db, ctx } = await officeContext();
  const [months, earlier] = await Promise.all([expectedRent(db, ctx), earlierRent(db, ctx)]);
  const max = Math.max(1, ...months.map((m) => m.total));
  // Nothing due all year: say why once instead of listing twelve zeros.
  if (months.every((m) => m.total === 0)) {
    if (earlier.length === 0) return <Empty k="rent.empty" />;
    return (
      <>
        <p><T k="rent.allPast" /></p>
        <h3 className="dash-h3"><T k="rent.earlier" /></h3>
        <DueList rows={earlier} />
      </>
    );
  }
  return (
    <>
      <div className="page-action"><EjarLink /></div>
      <div className="months">
        {months.map((m, i) => (
          <details key={m.month} className="month" open={i === 0 && m.due.length > 0}>
            <summary>
              <span className="month-name"><MonthName month={m.month} /></span>
              <span className="bar" aria-hidden="true"><i style={{ inlineSize: `${(m.total / max) * 100}%` }} /></span>
              <b><Sar n={m.total} /></b>
            </summary>
            {m.due.length === 0 && <p className="dash-muted"><T k="rent.nothing" /></p>}
            <DueList rows={m.due} />
          </details>
        ))}
      </div>
      {earlier.length > 0 && <Reveal label="rent.earlier" quiet><DueList rows={earlier} /></Reveal>}
    </>
  );
}
