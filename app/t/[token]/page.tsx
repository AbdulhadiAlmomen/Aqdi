import { tenantAccept, tenantDecline } from "@/app/actions/portal";
import { ActionForm } from "@/components/ActionForm";
import { DualDate } from "@/components/DualDate";
import { Col, Day, Duo, Empty, Sar, Status, Two } from "@/components/office";
import { T } from "@/lib/i18n";
import { buildingText, unitText } from "@/lib/office/labels";
import { portalPage, type View } from "./gate";

export default function HomePage({ params }: PageProps<"/t/[token]">) {
  return portalPage(params, (v) => <Home {...v} />);
}

// Home: the contract and what the office announced. A renewal offer waiting for an answer comes first.
function Home({ token, access, d }: View) {
  const c = d.current;
  const offer = d.offer;
  const next = d.installments[0];
  return (
    <>
      <div className="dash-top">
        <div>
          <p className="dash-eyebrow">{access.officeName}</p>
          <h1><T k="portal.hello" vars={{ name: access.name }} /></h1>
        </div>
        {access.officePhone && <a className="btn btn-quiet" href={`tel:${access.officePhone}`}><T k="portal.call" /></a>}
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
                  {next && <div><dt><T k="portal.next" /></dt><dd><Sar n={next.amount} /> · <DualDate iso={next.dueDate} /></dd></div>}
                </dl>
              </>
            ) : <Empty k="portal.noContract" />}
          </Col>
        </div>
        <Col title="portal.notices">
          {d.notices.length === 0 && <Empty k="portal.noNotices" />}
          <ul className="rows">
            {d.notices.map((n) => (
              <li key={n.id} className="row"><span className="row-main"><b>{n.title}</b><span className="pre">{n.body}</span><small><Day at={n.createdAt} /></small></span></li>
            ))}
          </ul>
        </Col>
      </Duo>
    </>
  );
}
