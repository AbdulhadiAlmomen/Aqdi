import Link from "next/link";
import { notFound } from "next/navigation";
import { removeContract } from "@/app/actions/office";
import { ActionForm } from "@/components/ActionForm";
import { DualDate } from "@/components/DualDate";
import { EjarLink, Sar, Section, Status, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { addDays, riyadhDay } from "@/lib/office/context";
import { buildingText, unitText } from "@/lib/office/labels";
import { leaseState, listContracts, listInstallments } from "@/lib/office/properties";

type Props = PageProps<"/dashboard/contracts/[id]">;
export default function ContractPage({ params }: Props) {
  return (
    <>
      <p className="back"><Link href="/dashboard/contracts"><T k="overview.allContracts" /></Link></p>
        <Contract params={params} />
    </>
  );
}

async function Contract({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const { db, ctx } = await officeContext();
  const [c] = await listContracts(db, ctx, { contractId: id });
  if (!c) notFound();
  const payments = await listInstallments(db, ctx, id);
  const day = riyadhDay();
  const state = leaseState(c.startDate, c.endDate, day, addDays(day, 60));
  return (
    <>
      <div className="dash-top">
        <div>
          <p className="dash-eyebrow"><T k="con.details" vars={{ number: c.contractNumber }} /></p>
          <h1>{c.tenantName}</h1>
        </div>
        <Status k={`lease.${state}`} value={state} />
      </div>
      <dl className="facts">
        <div><dt><T k="col.unit" /></dt><dd><Two t={unitText(c)} />, <Two t={buildingText(c)} /></dd></div>
        <div><dt><T k="col.start" /></dt><dd><DualDate iso={c.startDate} /></dd></div>
        <div><dt><T k="col.end" /></dt><dd><DualDate iso={c.endDate} /></dd></div>
        <div><dt><T k="col.rent" /></dt><dd><Sar n={c.annualRent} /> · <T k={`cycle.${c.paymentCycle}`} /></dd></div>
      </dl>
      <div className="dash-actions">
        <Link href={`/dashboard/tenants/${c.tenantId}`} className="btn btn-primary btn-sm"><T k="ten.link" /></Link>
        <Link href="/dashboard/contracts" className="btn btn-quiet btn-sm"><T k="con.renew" /></Link>
        <EjarLink />
      </div>
      <Section title="con.schedule">
        <p className="dash-muted sec-note"><T k="con.scheduleNote" /></p>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead><tr><th>#</th><th><T k="label.dueDate" /></th><th><T k="label.amount" /></th></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}><td>{p.sequence}</td><td><DualDate iso={p.dueDate} /></td><td className="cell-num"><Sar n={p.amount} /></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      {ctx.role === "admin" && (
        <div className="danger">
          <p><T k="con.deleteHint" /></p>
          <ActionForm action={removeContract} hidden={{ id: c.id }} submit="con.delete" quiet small confirm showOk={false} />
        </div>
      )}
    </>
  );
}
