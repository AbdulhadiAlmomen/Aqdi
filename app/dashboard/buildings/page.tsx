import { removeBuilding, removeUnit, saveBuilding, saveUnit } from "@/app/actions/office";
import { ActionForm, Select } from "@/components/ActionForm";
import { Owners } from "@/components/dash/owners";
import { Col, Duo, Empty, Field, PageHead, Reveal, Start, Status, Two } from "@/components/office";
import Link from "next/link";
import { officeContext } from "@/lib/dal";
import { T, type MessageKey } from "@/lib/i18n";
import { addDays, riyadhDay } from "@/lib/office/context";
import { both, buildingText, people, unitText, type Option } from "@/lib/office/labels";
import { leaseState, listBuildings, listContracts, listOwners, listUnits } from "@/lib/office/properties";

export default function BuildingsPage() {
  return (
    <>
      <PageHead title="nav.properties" />
      <Duo tint="properties">
        <Col title="nav.buildings" lede="bld.lede"><Buildings /></Col>
        <OwnersCol />
      </Duo>
    </>
  );
}

const OwnersCol = async () => ((await officeContext()).ctx.role === "admin" ? <Col title="nav.owners" lede="own.lede"><Owners /></Col> : null);

type Building = Awaited<ReturnType<typeof listBuildings>>[number];
type Unit = Awaited<ReturnType<typeof listUnits>>[number];

// `owners` is null for staff: they can't see or change who owns a building.
const BuildingFields = ({ b, owners }: { b?: Building; owners: Option[] | null }) => (
  <>
    <Field label="label.buildingNumber"><input name="buildingNumber" defaultValue={b?.buildingNumber ?? ""} dir="ltr" /></Field>
    <Field label="label.propertyDistrict"><input name="district" defaultValue={b?.district ?? ""} /></Field>
    <Field label="label.propertyCity" optional><input name="city" defaultValue={b?.city ?? ""} /></Field>
    <Field label="label.propertyStreet" optional><input name="street" defaultValue={b?.street ?? ""} /></Field>
    <Field label="label.postalCode" optional><input name="postalCode" defaultValue={b?.postalCode ?? ""} dir="ltr" /></Field>
    <Field label="label.deedNumber" optional><input name="deedNumber" defaultValue={b?.deedNumber ?? ""} dir="ltr" /></Field>
    {owners ? (
      <Field label="bld.owner" optional><Select name="ownerId" options={owners} empty={both("bld.noOwner")} defaultValue={b?.ownerId} /></Field>
    ) : (
      <input type="hidden" name="ownerId" value={b?.ownerId ?? ""} />
    )}
  </>
);

const UnitFields = ({ u }: { u?: Unit }) => (
  <>
    <Field label="label.unitNumber"><input name="unitNumber" defaultValue={u?.unitNumber ?? ""} dir="ltr" /></Field>
    <Field label="label.unitType" optional hint="bld.unitTypeHint"><input name="unitType" defaultValue={u?.unitType ?? ""} /></Field>
    <Field label="label.unitFloor" optional><input name="floor" defaultValue={u?.floor ?? ""} /></Field>
    <Field label="label.unitArea" optional><input name="areaSqm" type="number" min="0" step="0.01" defaultValue={u?.areaSqm ? Number(u.areaSqm) : ""} dir="ltr" /></Field>
  </>
);

async function Buildings() {
  const { db, ctx } = await officeContext();
  const admin = ctx.role === "admin";
  const [buildings, units, contracts, owners] = await Promise.all([listBuildings(db, ctx), listUnits(db, ctx), listContracts(db, ctx), admin ? listOwners(db, ctx) : null]);
  const day = riyadhDay();
  const soon = addDays(day, 60);
  const ownerOptions = owners && people(owners);

  return (
    <>
      {!ctx.scope && (
        <Reveal label="bld.add">
          <ActionForm action={saveBuilding} submit="bld.add" reset><BuildingFields owners={ownerOptions} /></ActionForm>
        </Reveal>
      )}
      {buildings.length === 0 && <Start k="bld.none" steps={["bld.how1", "bld.how2", "bld.how3"]} />}
      {buildings.map((b) => {
        const own = units.filter((u) => u.buildingId === b.id);
        const rows = own.map((u) => {
          const lease = contracts.find((c) => c.unitId === u.id && c.startDate <= day && c.endDate >= day);
          const next = contracts.find((c) => c.unitId === u.id && c.startDate > day);
          return { u, lease, next };
        });
        return (
          <section key={b.id} className="dash-section dash-card bld">
            <div className="sec-head">
              <div>
                <p className="dash-big"><Two t={buildingText(b)} /></p>
                <p className="dash-muted">
                  <span lang="ar">{[b.street, b.city].filter(Boolean).join("، ")}</span>
                  <span lang="en">{[b.street, b.city].filter(Boolean).join(", ")}</span>
                  {b.ownerName && <> · <T k="bld.owner" />: {b.ownerName}</>}
                </p>
              </div>
              <span className="st st-calm"><T k="bld.occupancy" vars={{ n: String(rows.filter((r) => r.lease).length), total: String(own.length) }} /></span>
            </div>
            {own.length === 0 && <Empty k="bld.noUnits" />}
            <ul className="units">
              {rows.map(({ u, lease, next }) => {
                const c = lease ?? next;
                const state = c ? leaseState(c.startDate, c.endDate, day, soon) : "vacant";
                return (
                  <li key={u.id}>
                    <details className="unit">
                      <summary className="row-line">
                        <b><Two t={unitText(u)} /></b>
                        <span className="unit-who">{c?.tenantName}</span>
                        <Status k={(state === "vacant" ? "bld.vacant" : `lease.${state}`) as MessageKey} value={state} />
                        <i className="chev" aria-hidden="true" />
                      </summary>
                      <div className="unit-body">
                        {c && <p><Link href={`/dashboard/contracts/${c.id}`} className="dash-link"><T k="con.details" vars={{ number: c.contractNumber }} /></Link></p>}
                        <ActionForm action={saveUnit} submit="common.save" hidden={{ id: u.id }}><UnitFields u={u} /></ActionForm>
                        {admin && !contracts.some((x) => x.unitId === u.id) && <ActionForm action={removeUnit} hidden={{ id: u.id }} submit="common.delete" quiet small confirm />}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
            <div className="bld-foot">
              <Reveal label="bld.addUnit" quiet>
                <ActionForm action={saveUnit} submit="bld.addUnit" hidden={{ buildingId: b.id }} reset><UnitFields /></ActionForm>
              </Reveal>
              <Reveal label="common.edit" quiet>
                <ActionForm action={saveBuilding} submit="common.save" hidden={{ id: b.id }}><BuildingFields b={b} owners={ownerOptions} /></ActionForm>
                {admin && own.length === 0 && <ActionForm action={removeBuilding} hidden={{ id: b.id }} submit="common.delete" quiet small confirm />}
              </Reveal>
            </div>
          </section>
        );
      })}
    </>
  );
}
