import Link from "next/link";
import { DualDate } from "@/components/DualDate";
import { Empty, OfficePage, Sar, Status, Tabs, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { addDays, riyadhDay } from "@/lib/office/context";
import { buildingText, unitText } from "@/lib/office/labels";
import { leaseState, listContracts } from "@/lib/office/properties";

type Props = PageProps<"/dashboard/contracts">;
export default function ContractsPage({ searchParams }: Props) {
  return (
    <OfficePage title="nav.contracts" lede="con.lede">
      <Contracts searchParams={searchParams} />
    </OfficePage>
  );
}

const STATES = ["active", "ending", "upcoming", "ended"] as const;

async function Contracts({ searchParams }: Pick<Props, "searchParams">) {
  const picked = (await searchParams).show;
  const { db, ctx } = await officeContext();
  const day = riyadhDay();
  const all = (await listContracts(db, ctx)).map((c) => ({ ...c, state: leaseState(c.startDate, c.endDate, day, addDays(day, 60)) }));
  const show = STATES.find((s) => s === picked) ?? "all";
  const rows = show === "all" ? all : all.filter((c) => c.state === show);
  return (
    <>
      <Tabs
        current={show}
        items={[
          { value: "all", href: "/dashboard/contracts", label: <><T k="common.all" /> ({all.length})</> },
          ...STATES.map((s) => ({ value: s, href: `/dashboard/contracts?show=${s}`, label: <><T k={`lease.${s}`} /> ({all.filter((c) => c.state === s).length})</> })),
        ]}
      />
      {rows.length === 0 ? (
        <Empty k="con.empty" />
      ) : (
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th><T k="col.tenant" /></th>
                <th><T k="col.unit" /></th>
                <th><T k="col.start" /></th>
                <th><T k="col.end" /></th>
                <th><T k="col.rent" /></th>
                <th><T k="bld.status" /></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/dashboard/contracts/${c.id}`} className="dash-link">{c.tenantName}</Link>
                    <small><bdi dir="ltr">{c.contractNumber}</bdi></small>
                  </td>
                  <td><Two t={unitText(c)} /><small><Two t={buildingText(c)} /></small></td>
                  <td><DualDate iso={c.startDate} /></td>
                  <td><DualDate iso={c.endDate} /></td>
                  <td className="cell-num"><Sar n={c.annualRent} /><small><T k={`cycle.${c.paymentCycle}`} /></small></td>
                  <td><Status k={`lease.${c.state}`} value={c.state} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
