import { Select } from "@/components/ActionForm";
import { Field } from "@/components/office";
import { both, type Option } from "@/lib/office/labels";
import type { listBuildings } from "@/lib/office/properties";

type Building = Awaited<ReturnType<typeof listBuildings>>[number];

// `owners` is null for staff: they can't see or change who owns a building.
export const BuildingFields = ({ b, owners }: { b?: Building; owners: Option[] | null }) => (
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
