import Link from "next/link";
import { publishAnnouncement, removeAnnouncement } from "@/app/actions/office";
import { ActionForm, Select } from "@/components/ActionForm";
import { Col, Day, Duo, Field, PageHead, Reveal, Start, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { both, buildingOptions, buildingText } from "@/lib/office/labels";
import { listBuildings } from "@/lib/office/properties";
import { listAnnouncements, listChats } from "@/lib/office/work";

type Props = PageProps<"/dashboard/messages">;
export default function MessagesPage({ searchParams }: Props) {
  return (
    <>
      <PageHead title="nav.messages" />
      <Messages searchParams={searchParams} />
    </>
  );
}

async function Messages({ searchParams }: Pick<Props, "searchParams">) {
  const { add } = await searchParams;
  const { db, ctx } = await officeContext();
  const [chats, notices, buildings] = await Promise.all([listChats(db, ctx), listAnnouncements(db, ctx), listBuildings(db, ctx)]);
  const started = chats.filter((c) => c.last);
  const quiet = chats.filter((c) => !c.last);
  return (
    <>
      <Duo tint="messages">
      <Col title="msg.chats" lede="msg.lede">
        {started.length === 0 && <Start k="msg.none" steps={["msg.how1", "msg.how2", "msg.how3"]} />}
        {chats.length === 0 && <p className="need"><T k="msg.needTenant" /></p>}
        <ul className="rows">
          {started.map((c) => (
            <li key={c.id}>
              <Link href={`/dashboard/messages/${c.id}`} className="row">
                <span className="row-main">
                  <b>{c.name}</b>
                  <small className="one-line" dir="auto">{c.last?.body}</small>
                </span>
                <span className="row-side">
                  {c.unread > 0 && <span className="unread">{c.unread}</span>}
                  {c.last && <small><Day at={c.last.createdAt} /></small>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {quiet.length > 0 && (
          <div className="after-rows">
            <Reveal label="msg.newChat" quiet>
              <ul className="mini">
                {quiet.map((c) => (
                  <li key={c.id}><Link href={`/dashboard/messages/${c.id}`}><span>{c.name}</span><i className="chev" aria-hidden="true" /></Link></li>
                ))}
              </ul>
            </Reveal>
          </div>
        )}
      </Col>
      <Col title="msg.announce" lede="msg.annLede">
      <Reveal label="msg.newAnnounce" open={add === "announcement"}>
        <ActionForm action={publishAnnouncement} submit="msg.publish" reset>
          <Field label="msg.to"><Select name="buildingId" options={buildingOptions(buildings)} empty={both(ctx.scope ? "common.choose" : "common.allBuildings")} /></Field>
          <Field label="msg.title"><input name="title" /></Field>
          <Field label="msg.body" wide><textarea name="body" rows={4} /></Field>
        </ActionForm>
      </Reveal>
        {notices.length === 0 && <Start k="msg.noAnnounce" steps={["msg.annHow1", "msg.annHow2", "msg.annHow3"]} />}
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
      </Col>
      </Duo>
    </>
  );
}
