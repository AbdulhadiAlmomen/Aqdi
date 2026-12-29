import { removeFile, uploadDocument } from "@/app/actions/office";
import { ActionForm, Select } from "@/components/ActionForm";
import { Day, Empty, Field, OfficePage, Reveal, Two } from "@/components/office";
import { FILE_KINDS } from "@/db/schema";
import { officeContext } from "@/lib/dal";
import { isDemoAccount } from "@/lib/demo-account";
import { T } from "@/lib/i18n";
import { listFiles, usedBytes } from "@/lib/office/files";
import { both, buildingOptions, buildingText, optionsOf, people } from "@/lib/office/labels";
import { listBuildings, listTenants } from "@/lib/office/properties";

export default function DocumentsPage() {
  return (
    <OfficePage title="nav.documents" lede="doc.lede">
      <Documents />
    </OfficePage>
  );
}

const mb = (n: number) => (n / 1024 / 1024).toFixed(n < 10_485_760 ? 1 : 0);

async function Documents() {
  const { db, ctx, member } = await officeContext();
  const [files, tenants, buildings, space] = await Promise.all([listFiles(db, ctx), listTenants(db, ctx), listBuildings(db, ctx), usedBytes(db, ctx.officeId)]);
  return (
    <>
      {isDemoAccount(member.email) ? (
        <p className="notice"><T k="demo.fileOff" /></p>
      ) : (
        <Reveal label="doc.add">
          <ActionForm action={uploadDocument} submit="doc.upload" reset>
            <Field label="doc.file" wide><input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" /></Field>
            <Field label="doc.kind"><Select name="kind" options={optionsOf("doc.k", FILE_KINDS)} defaultValue="contract" /></Field>
            <Field label="common.building" optional><Select name="buildingId" options={buildingOptions(buildings)} empty={both("common.noBuilding")} /></Field>
            <Field label="doc.tenant" optional><Select name="tenantId" options={people(tenants)} empty={both("doc.noTenant")} /></Field>
            <label className="check is-wide"><input type="checkbox" name="shared" /><T k="doc.share" /></label>
          </ActionForm>
        </Reveal>
      )}
      <p className="dash-muted sec-note"><T k="doc.used" vars={{ used: mb(space.used), quota: mb(space.quota) }} /></p>
      {files.length === 0 && <Empty k="doc.empty" />}
      <ul className="rows">
        {files.map((f) => (
          <li key={f.id} className="row">
            <span className="row-main">
              <b><a className="plain-link" href={`/api/files/${f.id}`} target="_blank" rel="noopener"><bdi>{f.name}</bdi></a></b>
              <small>
                <T k={`doc.k.${f.kind}`} />
                {f.tenantName && ` · ${f.tenantName}`}
                {f.buildingId && <> · <Two t={buildingText(f)} /></>}
              </small>
              <small><Day at={f.createdAt} /> · <T k="common.by" vars={{ name: f.uploadedBy }} /></small>
            </span>
            <span className="row-side is-actions">
              {f.shared && <span className="st st-info"><T k="doc.shared" /></span>}
              <ActionForm action={removeFile} hidden={{ id: f.id }} submit="common.delete" quiet small confirm showOk={false} />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
