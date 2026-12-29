import { approveCost, askOwner, rejectCost, removeOwner, saveOwner } from "@/app/actions/office";
import { ActionForm, LinkBox } from "@/components/ActionForm";
import { DualDate } from "@/components/DualDate";
import { Empty, Field, money, OfficePage, Reveal, Sar, Section, Status, Two } from "@/components/office";
import { adminContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { both, buildingText } from "@/lib/office/labels";
import { listBuildings, listOwners } from "@/lib/office/properties";
import { approvalToken, listCosts } from "@/lib/office/work";

export default function OwnersPage() {
  return (
    <OfficePage title="nav.owners" lede="own.lede">
      <Owners />
    </OfficePage>
  );
}

type Owner = Awaited<ReturnType<typeof listOwners>>[number];
const OwnerFields = ({ o }: { o?: Owner }) => (
  <>
    <Field label="own.name"><input name="name" defaultValue={o?.name ?? ""} /></Field>
    <Field label="common.mobile" optional><input name="mobile" type="tel" dir="ltr" defaultValue={o?.mobile ?? ""} /></Field>
    <Field label="common.note" optional wide><textarea name="note" rows={2} defaultValue={o?.note ?? ""} /></Field>
  </>
);

async function Owners() {
  const { db, ctx, member } = await adminContext();
  const [owners, buildings, costs] = await Promise.all([listOwners(db, ctx), listBuildings(db, ctx), listCosts(db, ctx)]);
  const waiting = costs.filter((c) => c.status === "pending");
  const decided = costs.filter((c) => c.decidedAt).slice(0, 10);

  return (
    <>
      <Section title="own.waiting" count={waiting.length}>
        {waiting.length === 0 && <Empty k="own.nothing" />}
        <ul className="rows">
          {waiting.map((c) => {
            const token = approvalToken(c.approvalEnc);
            return (
              <li key={c.id} className="row is-stack">
                <div className="row-line">
                  <span className="row-main">
                    <b>{c.description}</b>
                    <small>{c.buildingId ? <Two t={buildingText(c)} /> : <T k="common.noBuilding" />} · <DualDate iso={c.costDate} /> · <T k="common.by" vars={{ name: c.createdBy }} /></small>
                  </span>
                  <span className="row-side"><b><Sar n={c.amount} /></b></span>
                </div>
                <div className="dash-actions">
                  <ActionForm action={approveCost} hidden={{ id: c.id }} submit="own.approve" small showOk={false} />
                  <ActionForm action={rejectCost} hidden={{ id: c.id }} submit="own.reject" quiet small showOk={false} />
                  {!token && <ActionForm action={askOwner} hidden={{ id: c.id }} submit="own.askOwner" quiet small showOk={false} />}
                </div>
                {token && (
                  <>
                    <small className="form-hint"><T k="own.linkHint" /></small>
                    <LinkBox path={`/approve/${token}`} mobile={c.ownerMobile} text={both("own.waText", { name: c.ownerName ?? "", office: member.officeName, amount: money(c.amount), link: "{link}" })} />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="own.owners">
        <Reveal label="own.add">
          <ActionForm action={saveOwner} submit="own.add" reset><OwnerFields /></ActionForm>
        </Reveal>
        {owners.length === 0 && <Empty k="own.none" />}
        <ul className="rows">
          {owners.map((o) => {
            const own = buildings.filter((b) => b.ownerId === o.id);
            return (
              <li key={o.id} className="row is-stack">
                <span className="row-main">
                  <b>{o.name}</b>
                  {o.mobile && <small><a href={`tel:${o.mobile}`} dir="ltr">{o.mobile}</a></small>}
                  <small>{own.length ? own.map((b, i) => <span key={b.id}>{i > 0 && " · "}<Two t={buildingText(b)} /></span>) : <T k="own.noBuildings" />}</small>
                  {o.note && <small>{o.note}</small>}
                </span>
                <Reveal label="common.edit" quiet>
                  <ActionForm action={saveOwner} submit="common.save" hidden={{ id: o.id }}><OwnerFields o={o} /></ActionForm>
                  <ActionForm action={removeOwner} hidden={{ id: o.id }} submit="common.delete" quiet small confirm />
                </Reveal>
              </li>
            );
          })}
        </ul>
      </Section>

      {decided.length > 0 && (
        <Section title="own.recent">
          <ul className="rows">
            {decided.map((c) => (
              <li key={c.id} className="row">
                <span className="row-main"><b>{c.description}</b><small><T k="common.by" vars={{ name: c.decidedBy ?? "" }} /></small></span>
                <span className="row-side"><b><Sar n={c.amount} /></b><Status k={`cost.st.${c.status}`} value={c.status} /></span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
