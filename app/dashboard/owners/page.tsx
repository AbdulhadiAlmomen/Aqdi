import { removeOwner, saveOwner } from "@/app/actions/office";
import { ActionForm } from "@/components/ActionForm";
import { Empty, Field, OfficePage, Reveal, Two } from "@/components/office";
import { adminContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { buildingText } from "@/lib/office/labels";
import { listBuildings, listOwners } from "@/lib/office/properties";

export default function OwnersPage() {
  return (
    <OfficePage>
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
  const { db, ctx } = await adminContext();
  const [owners, buildings] = await Promise.all([listOwners(db, ctx), listBuildings(db, ctx)]);

  return (
    <>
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

    </>
  );
}
