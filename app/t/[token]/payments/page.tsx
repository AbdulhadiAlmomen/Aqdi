import { DualDate } from "@/components/DualDate";
import { Col, Duo, EjarLink, Empty, Sar } from "@/components/office";
import { T } from "@/lib/i18n";
import { portalPage, type View } from "../gate";

export default function PaymentsPage({ params }: PageProps<"/t/[token]/payments">) {
  return portalPage(params, (v) => <Payments {...v} />);
}

function Payments({ d }: View) {
  const [next, ...later] = d.installments;
  return (
    <>
      <div className="page-head"><h1><T k="portal.navPayments" /></h1></div>
      <Duo tint="money">
        <Col title="portal.next">
          {next ? <><p className="pay-next"><Sar n={next.amount} /></p><p className="dash-muted"><DualDate iso={next.dueDate} /></p></> : <Empty k="portal.noPayments" />}
          <div className="col-foot notice-row"><span><T k="portal.payEjar" /></span><EjarLink /></div>
        </Col>
        {later.length > 0 && (
          <Col title="portal.later" count={later.length}>
            <ul className="mini pays">
              {later.map((i) => <li key={i.id}><DualDate iso={i.dueDate} /><b><Sar n={i.amount} /></b></li>)}
            </ul>
          </Col>
        )}
      </Duo>
    </>
  );
}
