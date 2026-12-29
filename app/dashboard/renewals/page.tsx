import Link from "next/link";
import { acceptOffer, beginMoveOut, offerRenewal, saveMoveOut, stopMoveOut, withdrawOffer } from "@/app/actions/office";
import { ActionForm, DateInput } from "@/components/ActionForm";
import { DualDate } from "@/components/DualDate";
import { EjarLink, Empty, Field, OfficePage, Reveal, Sar, Section, Status, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T, type MessageKey } from "@/lib/i18n";
import { addDays, riyadhDay } from "@/lib/office/context";
import { buildingText, unitText } from "@/lib/office/labels";
import { listContracts, listMoveOuts, listOffers, type ContractRow } from "@/lib/office/properties";

export default function RenewalsPage() {
  return (
    <OfficePage>
      <Renewals />
    </OfficePage>
  );
}

const Who = ({ c }: { c: ContractRow }) => (
  <>
    <b><Link className="plain-link" href={`/dashboard/contracts/${c.id}`}>{c.tenantName}</Link></b>
    <small><Two t={unitText(c)} />, <Two t={buildingText(c)} /> · <Sar n={c.annualRent} /></small>
  </>
);

async function Renewals() {
  const { db, ctx } = await officeContext();
  const [contracts, offers, moves] = await Promise.all([listContracts(db, ctx), listOffers(db, ctx), listMoveOuts(db, ctx)]);
  const day = riyadhDay();
  const days = (iso: string) => Math.round((Date.parse(iso) - Date.parse(day)) / 86_400_000);
  const leaving = new Set(moves.map((m) => m.contractId));
  // Ended leases stay on the list until they're renewed or handed over (up to a year back).
  const ending = contracts.filter((c) => !c.replaced && !leaving.has(c.id) && c.endDate <= addDays(day, 90) && c.endDate >= addDays(day, -365));
  const steps = [["inspected", "ren.inspected"], ["keysReturned", "ren.keys"], ["depositSettled", "ren.deposit"], ["ejarClosed", "ren.ejar"]] as const satisfies readonly (readonly [string, MessageKey])[];

  return (
    <>
      <Section title="ren.ending" count={ending.length}>
        {ending.length === 0 && <Empty k="ren.none" />}
        <ul className="rows">
          {ending.map((c) => {
            const offer = offers.find((o) => o.contractId === c.id && o.status !== "withdrawn");
            const left = days(c.endDate);
            const start = c.endDate >= day ? addDays(c.endDate, 1) : day;
            const [y, ...md] = start.split("-");
            return (
              <li key={c.id} className="row is-stack">
                <div className="row-line">
                  <span className="row-main">
                    <Who c={c} />
                    <small><DualDate iso={c.endDate} /></small>
                  </span>
                  <span className="row-side">
                    <span className={`st ${left < 0 ? "st-bad" : left <= 30 ? "st-warn" : "st-calm"}`}>
                      <T k={left < 0 ? "ren.endedAgo" : "ren.daysLeft"} vars={{ n: String(Math.abs(left)) }} />
                    </span>
                  </span>
                </div>
                {offer && (
                  <div className="offer-line">
                    <Status k={`ren.${offer.status}`} value={offer.status} />
                    <span><Sar n={offer.newRent} /> · <DualDate iso={offer.newStart} /></span>
                    {offer.status === "sent" && (
                      <>
                        <ActionForm action={acceptOffer} hidden={{ id: offer.id }} submit="ren.recordYes" quiet small showOk={false} />
                        <ActionForm action={withdrawOffer} hidden={{ id: offer.id }} submit="ren.withdraw" quiet small showOk={false} />
                      </>
                    )}
                    {offer.status === "accepted" && (
                      <>
                        <span><T k="ren.next" /></span>
                        <EjarLink />
                        <Link className="btn btn-quiet btn-sm" href="/dashboard/import"><T k="nav.import" /></Link>
                      </>
                    )}
                  </div>
                )}
                <div className="choices">
                {offer?.status !== "accepted" && offer?.status !== "sent" && (
                  <Reveal label="ren.offer">
                    <ActionForm action={offerRenewal} submit="ren.send" hidden={{ contractId: c.id }}>
                      <Field label="ren.newRent"><input name="newRent" type="number" min="0" step="0.01" dir="ltr" defaultValue={Number(c.annualRent)} /></Field>
                      <Field label="ren.newStart"><DateInput name="newStart" defaultValue={start} /></Field>
                      <Field label="ren.newEnd"><DateInput name="newEnd" defaultValue={addDays(`${Number(y) + 1}-${md.join("-") === "02-29" ? "03-01" : md.join("-")}`, -1)} /></Field>
                      <Field label="common.note" optional wide><textarea name="note" rows={2} /></Field>
                    </ActionForm>
                  </Reveal>
                )}
                <Reveal label="ren.moveOut" quiet>
                  <ActionForm action={beginMoveOut} submit="ren.startMove" hidden={{ contractId: c.id }} showOk={false}>
                    <Field label="ren.moveDate"><DateInput name="date" defaultValue={c.endDate >= day ? c.endDate : day} /></Field>
                  </ActionForm>
                </Reveal>
                </div>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="ren.moveOuts" count={moves.length}>
        {moves.length === 0 && <Empty k="ren.noMoves" />}
        <ul className="rows">
          {moves.map((m) => {
            const c = contracts.find((x) => x.id === m.contractId)!;
            const complete = steps.every(([name]) => m[name]);
            return (
              <li key={m.id} className="row is-stack">
                <div className="row-line">
                  <span className="row-main">
                    <Who c={c} />
                    <small><T k="ren.moveDate" />: <DualDate iso={m.moveOutDate} />{m.byTenant && <> · <T k="ren.byTenant" /></>}</small>
                  </span>
                  {complete && <span className="row-side"><span className="st st-good"><T k="ren.complete" /></span></span>}
                </div>
                <ActionForm action={saveMoveOut} submit="common.save" hidden={{ id: m.id }} small className="checks">
                  {steps.map(([name, k]) => (
                    <label key={name} className="check"><input type="checkbox" name={name} defaultChecked={m[name]} /><T k={k} /></label>
                  ))}
                </ActionForm>
                <ActionForm action={stopMoveOut} hidden={{ id: m.id }} submit="ren.cancelMove" quiet small confirm showOk={false} />
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}
