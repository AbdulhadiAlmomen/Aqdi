import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { changeRequest, createCost } from "@/app/actions/office";
import { ActionForm, DateInput, Select } from "@/components/ActionForm";
import { DualDate } from "@/components/DualDate";
import { Day, Field, Reveal, Sar, Section, Status, Two } from "@/components/office";
import { COST_CATEGORIES, REQUEST_STATUSES } from "@/db/schema";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { riyadhDay } from "@/lib/office/context";
import { both, buildingText, optionsOf, people, unitText } from "@/lib/office/labels";
import { getRequest, listMembers } from "@/lib/office/work";

type Props = PageProps<"/dashboard/maintenance/[id]">;
export default function RequestPage({ params }: Props) {
  return (
    <>
      <p className="back"><Link href="/dashboard/maintenance"><T k="req.back" /></Link></p>
      <Suspense fallback={<p className="dash-loading"><T k="dashboard.loading" /></p>}>
        <RequestDetails params={params} />
      </Suspense>
    </>
  );
}

async function RequestDetails({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const { db, ctx } = await officeContext();
  const [r, members] = await Promise.all([getRequest(db, ctx, id), listMembers(db, ctx)]);
  if (!r) notFound();

  return (
    <>
      <div className="dash-top">
        <div>
          <p className="dash-eyebrow"><T k={`req.cat.${r.category}`} /> · <Two t={unitText(r)} />, <Two t={buildingText(r)} /></p>
          <h1 className="h1-text">{r.description}</h1>
        </div>
        <Status k={`req.st.${r.status}`} value={r.status} />
      </div>
      <dl className="facts">
        {r.tenantName && <div><dt><T k="col.tenant" /></dt><dd><Link className="dash-link" href={`/dashboard/tenants/${r.tenantId}`}>{r.tenantName}</Link> <a href={`tel:${r.tenantMobile}`} dir="ltr">{r.tenantMobile}</a></dd></div>}
        <div><dt><T k="common.date" /></dt><dd><Day at={r.createdAt} /></dd></div>
        {r.preferredTime && <div><dt><T k="req.preferred" /></dt><dd>{r.preferredTime}</dd></div>}
        {r.scheduledFor && <div><dt><T k="req.scheduled" /></dt><dd><DualDate iso={r.scheduledFor} /></dd></div>}
        {r.rating && <div><dt><T k="req.rating" /></dt><dd><span className="stars" aria-hidden="true">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span> <bdi>{r.rating}/5</bdi>{r.ratingNote && <small>{r.ratingNote}</small>}</dd></div>}
      </dl>

      {r.photos.length > 0 && (
        <Section title="req.photos">
          <div className="photos">
            {r.photos.map((p) => (
              <a key={p.id} href={`/api/files/${p.id}`} target="_blank" rel="noopener">
                {/* A private, per-request image: the optimizer must not cache it. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/${p.id}`} alt={p.name} loading="lazy" />
              </a>
            ))}
          </div>
        </Section>
      )}

      <Section title="req.update">
        <div className="dash-card">
          <ActionForm key={`${r.status}${r.assigneeId}${r.events.length}`} action={changeRequest} submit="common.save" hidden={{ id: r.id }}>
            <Field label="req.status"><Select name="status" options={optionsOf("req.st", REQUEST_STATUSES)} defaultValue={r.status} /></Field>
            <Field label="req.assignee"><Select name="assigneeId" options={people(members)} empty={both("common.none")} defaultValue={r.assigneeId} /></Field>
            <Field label="req.scheduled" optional><DateInput name="scheduledFor" defaultValue={r.scheduledFor ?? ""} /></Field>
            <Field label="req.addPhoto" optional><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" /></Field>
            <Field label="req.noteInternal" optional wide><textarea name="note" rows={2} /></Field>
          </ActionForm>
        </div>
      </Section>

      <Section title="req.cost">
        {r.costs.length > 0 && (
          <ul className="rows">
            {r.costs.map((c) => (
              <li key={c.id} className="row">
                <span className="row-main"><b>{c.description}</b></span>
                <span className="row-side"><b><Sar n={c.amount} /></b><Status k={`cost.st.${c.status}`} value={c.status} /></span>
              </li>
            ))}
          </ul>
        )}
        <Reveal label="req.addCost">
          <ActionForm action={createCost} submit="cost.add" reset hidden={{ requestId: r.id }}>
            <Field label="cost.what"><input name="description" /></Field>
            <Field label="cost.amount"><input name="amount" type="number" inputMode="decimal" min="0" step="0.01" dir="ltr" /></Field>
            <Field label="req.category"><Select name="category" options={optionsOf("cost.cat", COST_CATEGORIES)} defaultValue="maintenance" /></Field>
            <Field label="common.date"><DateInput name="costDate" defaultValue={riyadhDay()} /></Field>
            <Field label="cost.vendor" optional><input name="vendor" /></Field>
            <Field label="cost.receipt" optional><input type="file" name="receipt" accept="application/pdf,image/jpeg,image/png,image/webp" /></Field>
            <label className="check is-wide"><input type="checkbox" name="needsApproval" /><T k="cost.needsApproval" /></label>
          </ActionForm>
        </Reveal>
      </Section>

      <Section title="req.history">
        <ol className="history">
          {r.events.map((e) => (
            <li key={e.id}>
              {e.status && <Status k={`req.st.${e.status}`} value={e.status} />}
              <span><b>{e.actor}</b>{e.note && <> — {e.note}</>}<small><Day at={e.createdAt} /></small></span>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}
