import Link from "next/link";
import { notFound } from "next/navigation";
import { removeBuilding, removeUnit, saveBuilding, saveUnit } from "@/app/actions/office";
import { ActionForm } from "@/components/ActionForm";
import { BuildingFields } from "@/components/dash/building-fields";
import { Col, Duo, Empty, Field, Reveal, Status, Tabs, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T, type MessageKey } from "@/lib/i18n";
import { addDays, riyadhDay } from "@/lib/office/context";
import { buildingText, people, unitText } from "@/lib/office/labels";
import { leaseState, listBuildings, listContracts, listOwners, listUnits } from "@/lib/office/properties";

type Unit = Awaited<ReturnType<typeof listUnits>>[number];

const UnitFields = ({ u }: { u?: Unit }) => (
  <>
    <Field label="label.unitNumber"><input name="unitNumber" defaultValue={u?.unitNumber ?? ""} dir="ltr" /></Field>
    <Field label="label.unitType" optional hint="bld.unitTypeHint"><input name="unitType" defaultValue={u?.unitType ?? ""} /></Field>
    <Field label="label.unitFloor" optional><input name="floor" defaultValue={u?.floor ?? ""} /></Field>
    <Field label="label.unitArea" optional><input name="areaSqm" type="number" min="0" step="0.01" defaultValue={u?.areaSqm ? Number(u.areaSqm) : ""} dir="ltr" /></Field>
  </>
);

const SHOW = ["vacant", "occupied"] as const;

export default async function BuildingPage({ params, searchParams }: PageProps<"/dashboard/buildings/[id]">) {
  const [{ id }, { show: picked }] = await Promise.all([params, searchParams]);
  const { db, ctx } = await officeContext();
  const admin = ctx.role === "admin";
  const [buildings, allUnits, contracts, owners] = await Promise.all([listBuildings(db, ctx), listUnits(db, ctx), listContracts(db, ctx), admin ? listOwners(db, ctx) : null]);
  const b = buildings.find((x) => x.id === id);
  if (!b) notFound();
  const day = riyadhDay();
  const soon = addDays(day, 60);
  const units = allUnits
    .filter((u) => u.buildingId === id)
    // 2 before 10, not after it.
    .sort((x, y) => x.unitNumber.localeCompare(y.unitNumber, "en", { numeric: true }))
    .map((u) => {
      const lease = contracts.find((c) => c.unitId === u.id && c.startDate <= day && c.endDate >= day);
      const c = lease ?? contracts.find((x) => x.unitId === u.id && x.startDate > day);
      return { u, c, occupied: !!lease, state: c ? leaseState(c.startDate, c.endDate, day, soon) : ("vacant" as const) };
    });
  const full = units.filter((r) => r.occupied);
  const empty = units.filter((r) => !r.occupied);
  const show = SHOW.find((s) => s === picked) ?? "all";
  const rows = show === "all" ? units : show === "vacant" ? empty : full;
  const here = `/dashboard/buildings/${id}`;

  return (
    <>
      <p className="back"><Link href="/dashboard/buildings"><T k="nav.buildings" /></Link></p>
      <div className="dash-top bld-head">
        <div>
          <h1><Two t={buildingText(b)} /></h1>
          <p className="dash-muted">
            <span lang="ar">{[b.street, b.city].filter(Boolean).join("، ")}</span>
            <span lang="en">{[b.street, b.city].filter(Boolean).join(", ")}</span>
            {b.ownerName && <> · <T k="bld.owner" />: {b.ownerName}</>}
          </p>
        </div>
        <Reveal label="bld.edit" quiet>
          <ActionForm action={saveBuilding} submit="common.save" hidden={{ id }}><BuildingFields b={b} owners={owners && people(owners)} /></ActionForm>
          {admin && units.length === 0 && <ActionForm action={removeBuilding} hidden={{ id }} submit="bld.delete" quiet small confirm showOk={false} />}
        </Reveal>
      </div>
      <Duo tint="properties">
        <Col title="bld.units" lede="bld.unitsLede">
          <Reveal label="bld.addUnit">
            <ActionForm action={saveUnit} submit="bld.addUnit" hidden={{ buildingId: id }} reset><UnitFields /></ActionForm>
          </Reveal>
          {units.length > 0 && (
            <Tabs
              current={show}
              items={[
                { value: "all", href: here, label: <><T k="common.all" /> ({units.length})</> },
                { value: "vacant", href: `${here}?show=vacant`, label: <><T k="bld.vacantUnits" /> ({empty.length})</> },
                { value: "occupied", href: `${here}?show=occupied`, label: <><T k="bld.occupiedUnits" /> ({full.length})</> },
              ]}
            />
          )}
          {rows.length === 0 && <Empty k={units.length === 0 ? "bld.noUnits" : show === "vacant" ? "bld.allOccupied" : "bld.allVacant"} />}
          <ul className="units">
            {rows.map(({ u, c, state }) => (
              <li key={u.id}>
                <details className="unit">
                  <summary>
                    <span className="unit-name"><b><Two t={unitText(u)} /></b><small>{c?.tenantName ?? (u.floor ? <T k="bld.floor" vars={{ n: u.floor }} /> : null)}</small></span>
                    <Status k={(state === "vacant" ? "bld.vacant" : `lease.${state}`) as MessageKey} value={state} />
                  </summary>
                  <div className="unit-body">
                    {c && <p><Link href={`/dashboard/contracts/${c.id}`} className="dash-link"><T k="con.details" vars={{ number: c.contractNumber }} /></Link></p>}
                    <ActionForm action={saveUnit} submit="common.save" hidden={{ id: u.id }}><UnitFields u={u} /></ActionForm>
                    {admin && !contracts.some((x) => x.unitId === u.id) && <ActionForm action={removeUnit} hidden={{ id: u.id }} submit="common.delete" quiet small confirm />}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </Col>
      </Duo>
    </>
  );
}
