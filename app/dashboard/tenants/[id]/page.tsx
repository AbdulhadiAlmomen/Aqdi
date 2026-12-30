import Link from "next/link";
import { notFound } from "next/navigation";
import { createTenantLink, removeTenant, saveTenant, stopTenantLink } from "@/app/actions/office";
import { ActionForm, LinkBox } from "@/components/ActionForm";
import { DualDate } from "@/components/DualDate";
import { Day, Empty, Field, Reveal, Sar, Section, Status, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { addDays, riyadhDay } from "@/lib/office/context";
import { both, buildingText, unitText } from "@/lib/office/labels";
import { leaseState, listContracts, listTenants, tenantLink } from "@/lib/office/properties";
import { listRequests } from "@/lib/office/work";

type Props = PageProps<"/dashboard/tenants/[id]">;
export default function TenantPage({ params }: Props) {
  return (
    <>
      <p className="back"><Link href="/dashboard/tenants"><T k="nav.tenants" /></Link></p>
        <Tenant params={params} />
    </>
  );
}

async function Tenant({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const { db, ctx, member } = await officeContext();
  const t = (await listTenants(db, ctx)).find((x) => x.id === id);
  if (!t) notFound();
  const [link, contracts, requests] = await Promise.all([tenantLink(db, ctx, id), listContracts(db, ctx, { tenantId: id }), listRequests(db, ctx, { tenantId: id })]);
  const day = riyadhDay();

  return (
    <>
      <div className="dash-top">
        <h1>{t.name}</h1>
        <Link href={`/dashboard/messages/${t.id}`} className="btn btn-primary"><T k="ten.message" /></Link>
      </div>
      <dl className="facts">
        <div><dt><T k="common.mobile" /></dt><dd><a href={`tel:${t.mobile}`} dir="ltr">{t.mobile}</a></dd></div>
        <div><dt><T k={`idType.${t.idType}`} /></dt><dd><bdi dir="ltr">••••••{t.idLast4}</bdi></dd></div>
        {t.nationality && <div><dt><T k="label.tenantNationality" /></dt><dd>{t.nationality}</dd></div>}
      </dl>
      <Reveal label="common.edit" quiet>
        <ActionForm action={saveTenant} submit="common.save" hidden={{ id: t.id }}>
          <Field label="label.tenantName"><input name="name" defaultValue={t.name} /></Field>
          <Field label="label.tenantMobile"><input name="mobile" type="tel" defaultValue={t.mobile} dir="ltr" /></Field>
          <Field label="label.tenantNationality" optional><input name="nationality" defaultValue={t.nationality ?? ""} /></Field>
        </ActionForm>
      </Reveal>

      <Section title="ten.link">
        <div className="dash-card stack">
          <p className="dash-muted"><T k="ten.linkBody" /></p>
          {link ? (
            <>
              {link.locked ? (
                <p className="form-error"><T k="ten.locked" /></p>
              ) : (
                <LinkBox path={`/t/${link.token}`} mobile={t.mobile} text={both("ten.waText", { name: t.name, office: member.officeName, link: "{link}" })} />
              )}
              <p className="dash-muted">{link.lastOpenedAt ? <><T k="ten.lastOpened" />: <Day at={link.lastOpenedAt} /></> : <T k="ten.neverOpened" />}</p>
              <div className="dash-actions">
                <ActionForm action={createTenantLink} hidden={{ id: t.id }} submit="ten.newLink" quiet small confirm showOk={false} />
                <ActionForm action={stopTenantLink} hidden={{ id: t.id }} submit="ten.stopLink" quiet small confirm showOk={false} />
              </div>
              <small className="form-hint"><T k="ten.newLinkHint" /></small>
            </>
          ) : (
            <ActionForm action={createTenantLink} hidden={{ id: t.id }} submit="ten.makeLink" showOk={false} />
          )}
        </div>
      </Section>

      <Section title="ten.contracts">
        {contracts.length === 0 && <Empty k="ten.noContracts" />}
        <ul className="rows">
          {contracts.map((c) => {
            const state = leaseState(c.startDate, c.endDate, day, addDays(day, 60));
            return (
              <li key={c.id}>
                <Link href={`/dashboard/contracts/${c.id}`} className="row">
                  <span className="row-main">
                    <b><Two t={unitText(c)} />, <Two t={buildingText(c)} /></b>
                    <small><Sar n={c.annualRent} /></small>
                    <small><T k="col.end" />: <DualDate iso={c.endDate} /></small>
                  </span>
                  <span className="row-side"><Status k={`lease.${state}`} value={state} /></span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="ten.requests">
        {requests.length === 0 && <Empty k="req.empty" />}
        <ul className="rows">
          {requests.map((r) => (
            <li key={r.id}>
              <Link href={`/dashboard/maintenance/${r.id}`} className="row">
                <span className="row-main"><b>{r.description}</b><small><Day at={r.createdAt} /></small></span>
                <span className="row-side"><Status k={`req.st.${r.status}`} value={r.status} /></span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
      {ctx.role === "admin" && (
        <div className="danger">
          <p><T k="ten.deleteHint" /></p>
          <ActionForm action={removeTenant} hidden={{ id: t.id }} submit="ten.delete" quiet small confirm showOk={false} />
        </div>
      )}
    </>
  );
}
