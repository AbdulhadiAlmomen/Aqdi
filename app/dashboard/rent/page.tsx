import Link from "next/link";
import { DualDate } from "@/components/DualDate";
import { EjarLink, MonthName, OfficePage, Sar, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { buildingText, unitText } from "@/lib/office/labels";
import { expectedRent } from "@/lib/office/reports";

export default function RentPage() {
  return (
    <OfficePage title="nav.rent" lede="rent.lede">
      <Rent />
    </OfficePage>
  );
}

async function Rent() {
  const { db, ctx } = await officeContext();
  const months = await expectedRent(db, ctx);
  const max = Math.max(1, ...months.map((m) => m.total));
  return (
    <>
      <div className="notice notice-row"><span><T k="rent.ejarNote" /></span><EjarLink /></div>
      <div className="dash-card rent-total">
        <h2><T k="rent.next12" /></h2>
        <p className="dash-big"><Sar n={months.reduce((n, m) => n + m.total, 0)} /></p>
      </div>
      <div className="months">
        {months.map((m, i) => (
          <details key={m.month} className="month" open={i === 0 && m.due.length > 0}>
            <summary>
              <span className="month-name"><MonthName month={m.month} /></span>
              <span className="bar" aria-hidden="true"><i style={{ inlineSize: `${(m.total / max) * 100}%` }} /></span>
              <b><Sar n={m.total} /></b>
            </summary>
            {m.due.length === 0 && <p className="dash-muted"><T k="rent.nothing" /></p>}
            <ul className="mini">
              {m.due.map((d) => (
                <li key={d.id}>
                  <Link href={`/dashboard/contracts/${d.contractId}`}>
                    <span>{d.tenantName}<small><Two t={unitText(d)} />, <Two t={buildingText(d)} /> · <DualDate iso={d.dueDate} /></small></span>
                    <b><Sar n={d.amount} /></b>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </>
  );
}
