import { changePassword, saveSettings } from "@/app/actions/office";
import { ActionForm } from "@/components/ActionForm";
import { Field, OfficePage, Section } from "@/components/office";
import { currentOffice } from "@/lib/dal";
import { isDemoAccount } from "@/lib/demo-account";
import { T } from "@/lib/i18n";

export default function SettingsPage() {
  return (
    <OfficePage title="nav.settings" lede="set.lede">
      <Settings />
    </OfficePage>
  );
}

async function Settings() {
  const { member, data } = await currentOffice();
  const office = await data.office();
  return (
    <>
      {isDemoAccount(member.email) && <p className="notice"><T k="op.demoOff" /></p>}
      {member.role === "admin" && (
        <Section title="set.office">
          <div className="dash-card">
            <ActionForm action={saveSettings} submit="common.save">
              <Field label="field.officeName"><input name="name" defaultValue={office?.name} /></Field>
              <Field label="set.city" optional><input name="city" defaultValue={office?.city ?? ""} /></Field>
              <Field label="set.phone" optional hint="set.phoneHint"><input name="phone" type="tel" dir="ltr" defaultValue={office?.phone ?? ""} /></Field>
              <Field label="set.limit" optional hint="set.limitHint"><input name="approvalLimit" type="number" min="0" step="1" dir="ltr" defaultValue={office?.approvalLimit ? Number(office.approvalLimit) : ""} /></Field>
            </ActionForm>
          </div>
        </Section>
      )}
      <Section title="set.you">
        <dl className="facts">
          <div><dt><T k="field.name" /></dt><dd>{member.name}</dd></div>
          <div><dt><T k="field.email" /></dt><dd><bdi dir="ltr">{member.email}</bdi></dd></div>
          <div><dt><T k="common.role" /></dt><dd><T k={`dashboard.role.${member.role}`} /></dd></div>
        </dl>
      </Section>
      <Section title="set.password">
        <div className="dash-card">
          <ActionForm action={changePassword} submit="set.password" reset>
            <Field label="set.current"><input name="current" type="password" autoComplete="current-password" dir="ltr" /></Field>
            <Field label="set.new" hint="field.passwordHint"><input name="new" type="password" autoComplete="new-password" dir="ltr" /></Field>
          </ActionForm>
        </div>
      </Section>
    </>
  );
}
