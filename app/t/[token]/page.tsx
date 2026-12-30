import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { enterPortal, tenantAccept, tenantDecline, tenantLogOut, tenantMessage, tenantRate, tenantRequest } from "@/app/actions/portal";
import { ActionForm, ChatEnd, Select } from "@/components/ActionForm";
import { DualDate } from "@/components/DualDate";
import { Col, Day, Duo, EjarLink, Empty, Field, Reveal, Sar, Status, Two } from "@/components/office";
import { SiteHeader } from "@/components/SiteHeader";
import { getDb } from "@/db";
import { REQUEST_CATEGORIES } from "@/db/schema";
import { T, type MessageKey } from "@/lib/i18n";
import { MAX_ATTEMPTS } from "@/lib/office/properties";
import { both, buildingText, optionsOf, plain, unitText } from "@/lib/office/labels";
import { portalData, portalPhotos, portalSteps, portalTenant } from "@/lib/office/portal";

// The link is private: keep it out of search engines, and out of the address other sites are told.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

type Props = PageProps<"/t/[token]">;
export default function TenantPortalPage({ params }: Props) {
  return (
    <>
      <SiteHeader />
      <main className="wrap dash portal is-wide">
        <Suspense fallback={<p className="dash-loading"><T k="dashboard.loading" /></p>}>
          <Portal params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function Portal({ params }: Pick<Props, "params">) {
  const { token } = await params;
  const { access, open } = await portalTenant(token);
  if (!access) {
    return (
      <div className="auth-card portal-gate">
        <h1><T k="portal.badLink" /></h1>
        <p><T k="portal.badLinkBody" /></p>
        <p className="auth-alt"><Link href="/login/tenant"><T k="tlogin.title" /></Link></p>
      </div>
    );
  }
  if (!open) {
    return (
      <div className="auth-card portal-gate">
        <h1><T k="portal.title" vars={{ office: access.officeName }} /></h1>
        {access.failedAttempts >= MAX_ATTEMPTS ? (
          <p className="form-error"><T k="portal.locked" /></p>
        ) : (
          <ActionForm action={enterPortal} submit="portal.enter" hidden={{ token }} className="auth-form" showOk={false}>
            <Field label={`portal.digits.${access.idType}` as MessageKey}>
              <input name="digits" inputMode="numeric" maxLength={4} autoComplete="off" dir="ltr" className="digits" />
            </Field>
          </ActionForm>
        )}
      </div>
    );
  }

  const db = getDb();
  const [d, photos, steps] = await Promise.all([portalData(db, access), portalPhotos(db, access), portalSteps(db, access)]);
  const c = d.current;
  const offer = d.offer;

  return (
    <>
      <div className="dash-top">
        <div>
          <p className="dash-eyebrow">{access.officeName}</p>
          <h1><T k="portal.hello" vars={{ name: access.name }} /></h1>
        </div>
        <div className="dash-actions">
          {access.officePhone && <a className="btn btn-quiet btn-sm" href={`tel:${access.officePhone}`}><T k="portal.call" /></a>}
          <form action={tenantLogOut}><button type="submit" className="btn btn-quiet btn-sm"><T k="dashboard.logout" /></button></form>
        </div>
      </div>

      <Duo tint="properties">
        <div className="col-stack">
          {offer && offer.status !== "withdrawn" && (
            <div className="is-offer"><Col title="portal.offer">
              <div className="stack">
          <p className="dash-big"><Sar n={offer.newRent} /></p>
          <p className="dash-muted"><T k="col.start" />: <DualDate iso={offer.newStart} /><br /><T k="col.end" />: <DualDate iso={offer.newEnd} /></p>
          {offer.note && <p className="pre">{offer.note}</p>}
          {offer.status === "sent" ? (
            <div className="dash-actions">
              <ActionForm action={tenantAccept} hidden={{ token, id: offer.id }} submit="portal.offerYes" confirm showOk={false} />
              <ActionForm action={tenantDecline} hidden={{ token, id: offer.id }} submit="portal.offerNo" quiet confirm showOk={false} />
            </div>
          ) : (
            <p className="notice"><T k={offer.status === "accepted" ? "portal.offerYesDone" : "portal.offerNoDone"} /></p>
          )}
              </div>
            </Col></div>
          )}
          <Col title="portal.contract">
            {c ? (
              <>
                <p className="dash-big"><Two t={unitText(c)} />, <Two t={buildingText(c)} /></p>
                {d.live.length === 0 && <Status k="lease.ended" value="ended" />}
                <dl className="facts">
                  <div><dt><T k="col.start" /></dt><dd><DualDate iso={c.startDate} /></dd></div>
                  <div><dt><T k="col.end" /></dt><dd><DualDate iso={c.endDate} /></dd></div>
                  <div><dt><T k="col.rent" /></dt><dd><Sar n={c.annualRent} /></dd></div>
                </dl>
              </>
            ) : <Empty k="portal.noContract" />}
          </Col>
          <Col title="portal.requests" lede="portal.requestsLede">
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
        </div>
        <div className="col-stack">
          {c && (
            <Col title="portal.payments">
              {d.installments.length === 0 && <Empty k="portal.noPayments" />}
              <ul className="mini pays">
                {d.installments.slice(0, 4).map((i) => <li key={i.id}><DualDate iso={i.dueDate} /><b><Sar n={i.amount} /></b></li>)}
              </ul>
              {d.installments.length > 4 && <p className="dash-muted"><T k="portal.morePayments" vars={{ n: String(d.installments.length - 4) }} /></p>}
              <div className="col-foot notice-row"><span><T k="portal.payEjar" /></span><EjarLink /></div>
            </Col>
          )}
          {d.notices.length > 0 && (
            <Col title="portal.notices">
          <ul className="rows">
            {d.notices.map((n) => (
              <li key={n.id} className="row"><span className="row-main"><b>{n.title}</b><span className="pre">{n.body}</span><small><Day at={n.createdAt} /></small></span></li>
            ))}
          </ul>
            </Col>
          )}
          <Col title="portal.chat" lede="portal.chatLede">
          <div className="chat">
            {d.chat.length === 0 && <p className="dash-muted"><T k="msg.startChat" /></p>}
            {d.chat.map((m) => (
              <div key={m.id} className={`bubble${m.fromTenant ? " is-mine" : ""}`}>
                <p className="pre">{m.body}</p>
                <small><bdi>{m.author}</bdi> · <Day at={m.createdAt} /></small>
              </div>
            ))}
            <ChatEnd key={d.chat.length} />
          </div>
          <ActionForm action={tenantMessage} submit="msg.send" hidden={{ token }} reset showOk={false} className="chat-form">
            <Field label="msg.write"><textarea name="body" rows={2} /></Field>
          </ActionForm>
          </Col>
          {d.docs.length > 0 && (
            <Col title="portal.docs">
          <ul className="rows">
            {d.docs.map((f) => (
              <li key={f.id}><a className="row" href={`/t/${token}/files/${f.id}`} target="_blank" rel="noopener"><span className="row-main"><b><bdi>{f.name}</bdi></b><small><T k={`doc.k.${f.kind}`} /></small></span></a></li>
            ))}
          </ul>
            </Col>
          )}
        </div>
      </Duo>
    </>
  );
}
