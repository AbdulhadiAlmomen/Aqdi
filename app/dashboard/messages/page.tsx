import Link from "next/link";
import { publishAnnouncement, removeAnnouncement } from "@/app/actions/office";
import { ActionForm, Select } from "@/components/ActionForm";
import { Day, Empty, Field, OfficePage, Reveal, Section, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { both, buildingOptions, buildingText } from "@/lib/office/labels";
import { listBuildings } from "@/lib/office/properties";
import { listAnnouncements, listChats } from "@/lib/office/work";

export default function MessagesPage() {
  return (
    <OfficePage title="nav.messages" lede="msg.lede">
      <Messages />
    </OfficePage>
  );
}

async function Messages() {
  const { db, ctx } = await officeContext();
  const [chats, notices, buildings] = await Promise.all([listChats(db, ctx), listAnnouncements(db, ctx), listBuildings(db, ctx)]);
  return (
    <>
      <p className="notice"><T k="msg.where" /></p>
      <Reveal label="msg.newAnnounce">
        <ActionForm action={publishAnnouncement} submit="msg.publish" reset>
          <Field label="msg.to"><Select name="buildingId" options={buildingOptions(buildings)} empty={both(ctx.scope ? "common.choose" : "common.allBuildings")} /></Field>
          <Field label="msg.title"><input name="title" /></Field>
          <Field label="msg.body" wide><textarea name="body" rows={4} /></Field>
        </ActionForm>
      </Reveal>
      <Section title="msg.chats">
        {chats.length === 0 && <Empty k="msg.noChats" />}
        <ul className="rows">
          {chats.map((c) => (
            <li key={c.id}>
              <Link href={`/dashboard/messages/${c.id}`} className="row">
                <span className="row-main">
                  <b>{c.name}</b>
                  <small className="one-line">{c.last ? c.last.body : <T k="msg.startChat" />}</small>
                </span>
                <span className="row-side">
                  {c.unread > 0 && <span className="unread">{c.unread}</span>}
                  {c.last && <small><Day at={c.last.createdAt} /></small>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="msg.announce">
        {notices.length === 0 && <Empty k="msg.noAnnounce" />}
        <ul className="rows">
          {notices.map((n) => (
            <li key={n.id} className="row">
              <span className="row-main">
                <b>{n.title}</b>
                <span className="pre">{n.body}</span>
                <small>{n.buildingId ? <Two t={buildingText(n)} /> : <T k="common.allBuildings" />} · <Day at={n.createdAt} /> · <T k="common.by" vars={{ name: n.createdBy }} /></small>
              </span>
              <span className="row-side is-actions"><ActionForm action={removeAnnouncement} hidden={{ id: n.id }} submit="common.delete" quiet small confirm showOk={false} /></span>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
