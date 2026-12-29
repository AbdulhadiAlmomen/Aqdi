import Link from "next/link";
import { Empty, PageHead, Sar, Section, Tabs, Two } from "@/components/office";
import { adminContext } from "@/lib/dal";
import { T, type MessageKey } from "@/lib/i18n";
import { buildingText, unitText } from "@/lib/office/labels";
import { officeReport } from "@/lib/office/reports";

type Props = PageProps<"/dashboard/reports">;
export default function ReportsPage({ searchParams }: Props) {
  return (
    <>
      <PageHead title="nav.reports" back={{ href: "/dashboard/money", k: "nav.money" }} />
      <Reports searchParams={searchParams} />
    </>
  );
}

function Bars({ rows, prefix, sar }: { rows: { key: string; total: number }[]; prefix: string; sar?: boolean }) {
  if (!rows.length) return <p className="dash-muted"><T k="rep.noData" /></p>;
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.key}>
          <span><T k={`${prefix}.${r.key}` as MessageKey} /></span>
          <span className="bar" aria-hidden="true"><i style={{ inlineSize: `${(r.total / rows[0].total) * 100}%` }} /></span>
          <b>{sar ? <Sar n={r.total} /> : r.total}</b>
        </li>
      ))}
    </ul>
  );
}

async function Reports({ searchParams }: Pick<Props, "searchParams">) {
  const picked = Number((await searchParams).months);
  const months = [3, 6, 12].includes(picked) ? picked : 3;
  const { db, ctx } = await adminContext();
  const r = await officeReport(db, ctx, months);
  return (
    <>
      <Tabs current={String(months)} items={([3, 6, 12] as const).map((n) => ({ value: String(n), href: `/dashboard/reports?months=${n}`, label: <T k={`rep.${n}`} /> }))} />
      <div className="dash-stats is-four">
        <div className="dash-card"><h2><T k="rep.expected" /></h2><p className="dash-big"><Sar n={r.expectedRent} /></p></div>
        <div className="dash-card"><h2><T k="rep.spent" /></h2><p className="dash-big neg"><Sar n={-r.spent} /></p></div>
        <div className="dash-card"><h2><T k="rep.finish" /></h2><p className="dash-big">{r.avgDays === null ? "—" : <T k="rep.days" vars={{ n: r.avgDays.toFixed(1) }} />}</p></div>
        <div className="dash-card">
          <h2><T k="rep.rating" /></h2>
          <p className="dash-big">{r.avgRating === null ? "—" : <bdi>{r.avgRating.toFixed(1)} / 5</bdi>}</p>
          {r.ratings > 0 && <p className="dash-muted"><T k="rep.ofRatings" vars={{ n: String(r.ratings) }} /></p>}
        </div>
      </div>
      <div className="dash-grid">
        <div className="dash-card"><h2><T k="rep.costsBy" /></h2><Bars rows={r.byCategory} prefix="cost.cat" sar /></div>
        <div className="dash-card"><h2><T k="rep.requestsBy" /></h2><Bars rows={r.requestsByCategory} prefix="req.cat" /></div>
      </div>
      <Section title="rep.byBuilding">
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead><tr><th><T k="common.building" /></th><th><T k="overview.occupied" /></th><th><T k="rep.expected" /></th><th><T k="rep.spent" /></th></tr></thead>
            <tbody>
              {r.byBuilding.map((b) => (
                <tr key={b.building.id}>
                  <td><Two t={buildingText(b.building)} /></td>
                  <td><T k="bld.occupancy" vars={{ n: String(b.occupied), total: String(b.units) }} /></td>
                  <td className="cell-num"><Sar n={b.rent} /></td>
                  <td className="cell-num neg"><Sar n={-b.spent} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="rep.repeats">
        <p className="dash-muted sec-note"><T k="rep.repeatsHint" /></p>
        {r.repeats.length === 0 && <Empty k="rep.noRepeats" />}
        <ul className="rows">
          {r.repeats.map(({ request: q, count }) => (
            <li key={q.id}>
              <Link href={`/dashboard/maintenance/${q.id}`} className="row">
                <span className="row-main"><b><T k={`req.cat.${q.category}`} /></b><small><Two t={unitText(q)} />, <Two t={buildingText(q)} /></small></span>
                <span className="row-side"><span className="st st-warn"><T k="rep.times" vars={{ n: String(count) }} /></span></span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
