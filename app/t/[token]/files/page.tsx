import { Col, Duo, Empty } from "@/components/office";
import { T } from "@/lib/i18n";
import { portalPage, type View } from "../gate";

export default function FilesPage({ params }: PageProps<"/t/[token]/files">) {
  return portalPage(params, (v) => <Files {...v} />);
}

function Files({ token, d }: View) {
  return (
    <>
      <div className="page-head"><h1><T k="portal.docs" /></h1></div>
      <Duo tint="contracts">
        <Col title="portal.shared" lede="portal.sharedLede">
          {d.docs.length === 0 && <Empty k="portal.noDocs" />}
          <ul className="rows">
            {d.docs.map((f) => (
              <li key={f.id}><a className="row" href={`/t/${token}/files/${f.id}`} target="_blank" rel="noopener"><span className="row-main"><b><bdi>{f.name}</bdi></b><small><T k={`doc.k.${f.kind}`} /></small></span></a></li>
            ))}
          </ul>
        </Col>
      </Duo>
    </>
  );
}
