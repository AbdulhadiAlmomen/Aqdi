import Link from "next/link";
import { approveCost, askOwner, createCost, rejectCost, removeCost } from "@/app/actions/office";
import { ActionForm, DateInput, LinkBox, Select } from "@/components/ActionForm";
import { DualDate } from "@/components/DualDate";
import { Field, money, Reveal, Sar, Section, Start, Status, Two } from "@/components/office";
import { COST_CATEGORIES } from "@/db/schema";
import { currentOffice, officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { riyadhDay } from "@/lib/office/context";
import { both, buildingOptions, buildingText, optionsOf } from "@/lib/office/labels";
import { listBuildings } from "@/lib/office/properties";
import { approvalToken, listCosts } from "@/lib/office/work";

export async function Costs({ open }: { open: boolean }) {
  const { db, ctx } = await officeContext();
  const { data, member } = await currentOffice();
  const [costs, buildings, office] = await Promise.all([listCosts(db, ctx), listBuildings(db, ctx), data.office()]);
  const day = riyadhDay();
  const admin = ctx.role === "admin";
  // An admin decides waiting costs at the top of the page; everyone else just sees their status.
  const waiting = admin ? costs.filter((c) => c.status === "pending") : [];
  const rest = costs.filter((c) => !waiting.includes(c));

  return (
    <>
      <Reveal label="cost.add" open={open}>
        <ActionForm action={createCost} submit="cost.add" reset>
          <Field label="cost.what"><input name="description" /></Field>
          <Field label="cost.amount"><input name="amount" type="number" inputMode="decimal" min="0" step="0.01" dir="ltr" /></Field>
          <Field label="req.category"><Select name="category" options={optionsOf("cost.cat", COST_CATEGORIES)} empty={both("common.choose")} /></Field>
          <Field label="common.building"><Select name="buildingId" options={buildingOptions(buildings)} empty={both(ctx.scope ? "common.choose" : "common.noBuilding")} /></Field>
          <Field label="common.date"><DateInput name="costDate" defaultValue={day} /></Field>
          <Field label="cost.vendor" optional><input name="vendor" /></Field>
          <Field label="cost.receipt" optional wide><input type="file" name="receipt" accept="application/pdf,image/jpeg,image/png,image/webp" /></Field>
          <label className="check is-wide"><input type="checkbox" name="needsApproval" /><T k="cost.needsApproval" /></label>
        </ActionForm>
        {office?.approvalLimit && <p className="form-hint"><T k="cost.limitNote" vars={{ amount: money(office.approvalLimit) }} /></p>}
      </Reveal>
      {waiting.length > 0 && (
      <Section title="own.waiting" count={waiting.length}>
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
      )}
      {costs.length === 0 && <Start k="cost.empty" steps={["cost.how1", "cost.how2", "cost.how3"]} />}
      {waiting.length > 0 && rest.length > 0 && <h3 className="sub"><T k="cost.logged" /></h3>}
      <ul className="rows">
        {rest.map((c) => (
          <li key={c.id} className="row">
            <span className="row-main">
              <b>{c.description}</b>
              <small><T k={`cost.cat.${c.category}`} /> · {c.buildingId ? <Two t={buildingText(c)} /> : <T k="common.noBuilding" />}</small>
              <small>
                <DualDate iso={c.costDate} /> ·{" "}
                {c.receiptId ? <a className="dash-link" href={`/api/files/${c.receiptId}`} target="_blank" rel="noopener"><T k="cost.viewReceipt" /></a> : <T k="cost.noReceipt" />}
                {c.requestId && <> · <Link className="dash-link" href={`/dashboard/maintenance/${c.requestId}`}><T k="nav.maintenance" /></Link></>}
              </small>
            </span>
            <span className="row-side">
              <b className={c.status === "rejected" ? "struck" : "neg"}><Sar n={-Number(c.amount)} /></b>
              {c.status !== "logged" && <Status k={`cost.st.${c.status}`} value={c.status} />}
              {admin && <ActionForm action={removeCost} hidden={{ id: c.id }} submit="common.delete" quiet small confirm showOk={false} />}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
