import Link from "next/link";
import { saveBuilding } from "@/app/actions/office";
import { ActionForm } from "@/components/ActionForm";
import { BuildingFields } from "@/components/dash/building-fields";
import { Owners } from "@/components/dash/owners";
import { Col, Duo, PageHead, Reveal, Start, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { riyadhDay } from "@/lib/office/context";
import { buildingText, people } from "@/lib/office/labels";
import { listBuildings, listContracts, listOwners, listUnits } from "@/lib/office/properties";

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

// One short row per building, however many units it has; the units are on the building's own page.
async function Buildings() {
  const { db, ctx } = await officeContext();
  const [buildings, units, contracts, owners] = await Promise.all([listBuildings(db, ctx), listUnits(db, ctx), listContracts(db, ctx), ctx.role === "admin" ? listOwners(db, ctx) : null]);
  const day = riyadhDay();
  const taken = new Set(contracts.filter((c) => c.startDate <= day && c.endDate >= day).map((c) => c.unitId));

  return (
    <>
      {!ctx.scope && (
        <Reveal label="bld.add">
          <ActionForm action={saveBuilding} submit="bld.add" reset><BuildingFields owners={owners && people(owners)} /></ActionForm>
        </Reveal>
      )}
      {buildings.length === 0 && <Start k="bld.none" steps={["bld.how1", "bld.how2", "bld.how3"]} />}
      <ul className="rows">
        {buildings.map((b) => {
          const own = units.filter((u) => u.buildingId === b.id);
          const full = own.filter((u) => taken.has(u.id)).length;
          return (
            <li key={b.id}>
              <Link href={`/dashboard/buildings/${b.id}`} className="row">
                <span className="row-main">
                  <b><Two t={buildingText(b)} /></b>
                  {b.ownerName && <small><T k="bld.owner" />: {b.ownerName}</small>}
                </span>
                <span className="row-side occ">
                  {own.length === 0 ? <small><T k="bld.noUnits" /></small> : (
                    <>
                      <span className="bar" aria-hidden="true"><i style={{ inlineSize: `${(full / own.length) * 100}%` }} /></span>
                      <small><T k="bld.occupancy" vars={{ n: String(full), total: String(own.length) }} /></small>
                    </>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
