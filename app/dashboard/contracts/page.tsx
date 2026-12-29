import Link from "next/link";
import { DualDate } from "@/components/DualDate";
import { Documents } from "@/components/dash/documents";
import { Renewals } from "@/components/dash/renewals";
import { Col, ColLink, Duo, Empty, PageHead, Sar, Start, Status, Tabs, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { addDays, riyadhDay } from "@/lib/office/context";
import { buildingText, unitText } from "@/lib/office/labels";
import { leaseState, listContracts } from "@/lib/office/properties";

type Props = PageProps<"/dashboard/contracts">;
export default function ContractsPage({ searchParams }: Props) {
  return (
    <>
      <PageHead title="nav.contracts" />
      <Duo tint="contracts">
        <Col title="overview.allContracts" lede="con.lede"><Contracts searchParams={searchParams} /></Col>
        <div className="col-stack">
          <Renewals />
          <Col title="nav.documents" lede="doc.lede"><Documents /></Col>
        </div>
      </Duo>
    </>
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
      {!ctx.scope && <ColLink href="/dashboard/import" k="nav.import" />}
      {all.length > 0 && <Tabs
        current={show}
        items={[
          { value: "all", href: "/dashboard/contracts", label: <><T k="common.all" /> ({all.length})</> },
          ...STATES.filter((s) => s === show || all.some((c) => c.state === s)).map((s) => ({ value: s, href: `/dashboard/contracts?show=${s}`, label: <><T k={`lease.${s}`} /> ({all.filter((c) => c.state === s).length})</> })),
        ]}
      />}
      {all.length === 0 ? (
        <Start k="con.none" steps={["con.how1", "con.how2", "con.how3"]} />
      ) : rows.length === 0 ? (
        <Empty k="con.empty" />
      ) : (
        <ul className="rows">
          {rows.map((c) => (
            <li key={c.id}>
              <Link href={`/dashboard/contracts/${c.id}`} className="row">
                <span className="row-main">
                  <b>{c.tenantName}</b>
                  <small><Two t={unitText(c)} />, <Two t={buildingText(c)} /> · <Sar n={c.annualRent} /></small>
                </span>
                <span className="row-side">
                  <Status k={`lease.${c.state}`} value={c.state} />
                  <small><T k="col.end" />: <DualDate iso={c.endDate} /></small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
