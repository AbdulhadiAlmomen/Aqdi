import { changeMember, dropInvite, dropMember, inviteMember } from "@/app/actions/office";
import { ActionForm, InviteForm, Select } from "@/components/ActionForm";
import { Day, Field, OfficePage, Reveal, Section, Two } from "@/components/office";
import { MEMBERSHIP_ROLES } from "@/db/schema";
import { adminContext } from "@/lib/dal";
import { isDemoAccount } from "@/lib/demo-account";
import { T } from "@/lib/i18n";
import { both, buildingText, optionsOf } from "@/lib/office/labels";
import { listBuildings } from "@/lib/office/properties";
import { listAssignments, pendingInvites } from "@/lib/office/team";
import { listMembers } from "@/lib/office/work";

export default function TeamPage() {
  return (
    <OfficePage title="nav.team" lede="team.lede">
      <Team />
    </OfficePage>
  );
}

async function Team() {
  const { db, ctx, member } = await adminContext();
  const [members, buildings, assignments, invites] = await Promise.all([listMembers(db, ctx), listBuildings(db, ctx), listAssignments(db, ctx), pendingInvites(db, ctx)]);
  const roles = optionsOf("dashboard.role", MEMBERSHIP_ROLES);
  const locked = isDemoAccount(member.email);
  return (
    <>
      {locked && <p className="notice"><T k="op.demoOff" /></p>}
      <p className="dash-muted sec-note"><T k="team.adminMeans" /></p>
      <ul className="rows">
        {members.map((m) => {
          const own = assignments.filter((a) => a.membershipId === m.id).map((a) => a.buildingId);
          const mine = m.id === ctx.memberId;
          return (
            <li key={m.id} className="row is-stack">
              <div className="row-line">
                <span className="row-main">
                  <b>{m.name}{mine && <> (<T k="team.you" />)</>}</b>
                  <small><bdi dir="ltr">{m.email}</bdi></small>
                  <small><T k="team.sees" />: {own.length ? buildings.filter((b) => own.includes(b.id)).map((b, i) => <span key={b.id}>{i > 0 && " · "}<Two t={buildingText(b)} /></span>) : <T k="common.allBuildings" />}</small>
                </span>
                <span className="row-side"><span className="st st-calm"><T k={`dashboard.role.${m.role}`} /></span></span>
              </div>
              {!mine && !locked && (
                <Reveal label="common.edit" quiet>
                  <ActionForm action={changeMember} submit="common.save" hidden={{ id: m.id }}>
                    <Field label="common.role"><Select name="role" options={roles} defaultValue={m.role} /></Field>
                    <fieldset className="is-wide checks-box">
                      <legend className="form-label"><T k="nav.buildings" /></legend>
                      <small className="form-hint"><T k="team.buildingsHint" /></small>
                      {buildings.map((b) => (
                        <label key={b.id} className="check"><input type="checkbox" name="buildings" value={b.id} defaultChecked={own.includes(b.id)} /><Two t={buildingText(b)} /></label>
                      ))}
                    </fieldset>
                  </ActionForm>
                  <ActionForm action={dropMember} hidden={{ id: m.id }} submit="team.remove" quiet small confirm showOk={false} />
                  <small className="form-hint"><T k="team.removeHint" /></small>
                </Reveal>
              )}
            </li>
          );
        })}
      </ul>
      {!locked && (
        <Section title="team.invite">
          <div className="dash-card stack">
            <p className="dash-muted"><T k="team.inviteBody" /></p>
            <InviteForm action={inviteMember} text={both("team.waText", { office: member.officeName, link: "{link}" })}>
              <Field label="common.role"><Select name="role" options={roles} defaultValue="staff" /></Field>
            </InviteForm>
          </div>
        </Section>
      )}
      {invites.length > 0 && (
        <Section title="team.pending">
          <ul className="rows">
            {invites.map((i) => (
              <li key={i.id} className="row">
                <span className="row-main"><b><T k={`dashboard.role.${i.role}`} /></b><small><T k="team.expires" />: <Day at={i.expiresAt} /></small></span>
                <span className="row-side"><ActionForm action={dropInvite} hidden={{ id: i.id }} submit="common.cancel" quiet small showOk={false} /></span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
