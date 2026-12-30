import { tenantRate, tenantRequest } from "@/app/actions/portal";
import { ActionForm, Select } from "@/components/ActionForm";
import { DualDate } from "@/components/DualDate";
import { Col, Day, Duo, Empty, Field, Reveal, Status } from "@/components/office";
import { getDb } from "@/db";
import { REQUEST_CATEGORIES } from "@/db/schema";
import { T } from "@/lib/i18n";
import { both, optionsOf, plain, unitText } from "@/lib/office/labels";
import { portalPhotos, portalSteps } from "@/lib/office/portal";
import { portalPage, type View } from "../gate";

export default function RequestsPage({ params }: PageProps<"/t/[token]/requests">) {
  return portalPage(params, (v) => <Requests {...v} />);
}

async function Requests({ token, access, d }: View) {
  const [photos, steps] = await Promise.all([portalPhotos(getDb(), access), portalSteps(getDb(), access)]);
  return (
    <>
      <div className="page-head"><h1><T k="portal.requests" /></h1></div>
      <Duo tint="work">
          <Col title="portal.allRequests" lede="portal.requestsLede">
        {d.live.length > 0 && (
          <Reveal label="portal.newRequest">
            <ActionForm action={tenantRequest} submit="portal.sendRequest" hidden={{ token }} reset>
              <Field label="req.unit"><Select name="unitId" options={d.live.map((l) => ({ value: l.unitId, ...unitText(l) }))} defaultValue={d.live[0].unitId} /></Field>
              <Field label="req.category"><Select name="category" options={optionsOf("req.cat", REQUEST_CATEGORIES)} empty={both("common.choose")} /></Field>
              <Field label="req.description" wide><textarea name="description" rows={3} /></Field>
              <Field label="req.preferred" optional><input name="preferredTime" /></Field>
              <Field label="common.photo" optional><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" /></Field>
            </ActionForm>
          </Reveal>
        )}
        {d.requests.length === 0 && <Empty k="portal.noRequests" />}
        <ul className="rows">
          {d.requests.map((r) => (
            <li key={r.id} className="row is-stack">
              <div className="row-line">
                <span className="row-main">
                  <b>{r.description}</b>
                  <small><T k={`req.cat.${r.category}`} /> · <Day at={r.createdAt} /></small>
                  {r.scheduledFor && r.status !== "done" && <small><T k="req.scheduled" />: <DualDate iso={r.scheduledFor} /></small>}
                </span>
                <span className="row-side"><Status k={`req.st.${r.status}`} value={r.status} /></span>
              </div>
              <ol className="steps">
                {steps.filter((s, i, all) => s.requestId === r.id && s.status && all.findIndex((x) => x.requestId === r.id && x.status === s.status) === i).map((s) => (
                  <li key={s.status}><T k={`req.st.${s.status!}`} /><small><Day at={s.createdAt} /></small></li>
                ))}
              </ol>
              <div className="photos is-small">
                {photos.filter((p) => p.requestId === r.id).map((p) => (
                  <a key={p.id} href={`/t/${token}/files/${p.id}`} target="_blank" rel="noopener">
                    {/* A private image: the optimizer must not cache it. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/t/${token}/files/${p.id}`} alt="" loading="lazy" />
                  </a>
                ))}
              </div>
              {r.status === "done" && !r.rating && (
                <ActionForm action={tenantRate} submit="portal.rateSend" hidden={{ token, id: r.id }} small showOk={false}>
                  <Field label="portal.rate"><Select name="rating" options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), ...plain("★".repeat(n) + "☆".repeat(5 - n)) }))} defaultValue="5" /></Field>
                  <Field label="portal.rateNote" optional><input name="note" /></Field>
                </ActionForm>
              )}
              {r.rating && <small className="dash-muted"><T k="portal.rated" vars={{ n: String(r.rating) }} /></small>}
            </li>
          ))}
        </ul>
          </Col>
      </Duo>
    </>
  );
}
