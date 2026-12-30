import Link from "next/link";
import { changePassword, saveSettings } from "@/app/actions/office";
import { ActionForm } from "@/components/ActionForm";
import { Team } from "@/components/dash/team";
import { DualDate } from "@/components/DualDate";
import { HijriSwitch } from "@/components/HijriSwitch";
import { Col, Duo, Field, PageHead } from "@/components/office";
import { currentOffice } from "@/lib/dal";
import { isDemoAccount } from "@/lib/demo-account";
import { T } from "@/lib/i18n";
import { riyadhDay } from "@/lib/office/context";

export default function SettingsPage() {
  return (
    <>
      <PageHead title="nav.settings" />
      <Duo tint="settings">
        <div className="col-stack"><Settings /></div>
        <AdminCol />
      </Duo>
    </>
  );
}

async function AdminCol() {
  const { member, data } = await currentOffice();
  if (member.role !== "admin") return null;
  const paid = (await data.office())?.paid;
  return (
    <div className="col-stack">
      <Col title="nav.team" lede="team.adminMeans"><Team /></Col>
      <Col title="nav.billing">
        <Link href="/dashboard/billing" className="row">
          <span className="row-main"><b><T k={paid ? "dashboard.paidPlan" : "dashboard.upgrade"} /></b></span>
        </Link>
      </Col>
    </div>
  );
}

async function Settings() {
  const { member, data } = await currentOffice();
  const office = await data.office();
  return (
    <>
      {isDemoAccount(member.email) && <p className="notice"><T k="op.demoOff" /></p>}
      {member.role === "admin" && (
        <Col title="set.office" lede="set.officeLede">
            <ActionForm action={saveSettings} submit="common.save">
              <Field label="field.officeName"><input name="name" defaultValue={office?.name} /></Field>
              <Field label="set.city" optional><input name="city" defaultValue={office?.city ?? ""} /></Field>
              <Field label="set.phone" optional hint="set.phoneHint"><input name="phone" type="tel" dir="ltr" defaultValue={office?.phone ?? ""} /></Field>
              <Field label="set.limit" optional hint="set.limitHint"><input name="approvalLimit" type="number" min="0" step="1" dir="ltr" defaultValue={office?.approvalLimit ? Number(office.approvalLimit) : ""} /></Field>
            </ActionForm>
        </Col>
      )}
      <Col title="set.you">
        <dl className="facts">
          <div><dt><T k="field.name" /></dt><dd>{member.name}</dd></div>
          <div><dt><T k="field.email" /></dt><dd><bdi dir="ltr">{member.email}</bdi></dd></div>
          <div><dt><T k="common.role" /></dt><dd><T k={`dashboard.role.${member.role}`} /></dd></div>
        </dl>
      </Col>
      <Col title="set.dates" lede="set.datesLede">
        <HijriSwitch />
        <p className="col-foot"><T k="set.today" /> <DualDate iso={riyadhDay()} /></p>
      </Col>
      <Col title="set.password">
          <ActionForm action={changePassword} submit="set.password" reset>
            <Field label="set.current"><input name="current" type="password" autoComplete="current-password" dir="ltr" /></Field>
            <Field label="set.new" hint="field.passwordHint"><input name="new" type="password" autoComplete="new-password" dir="ltr" /></Field>
          </ActionForm>
      </Col>
    </>
  );
}
