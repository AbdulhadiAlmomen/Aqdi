import { tenantMessage, tenantRead } from "@/app/actions/portal";
import { ActionForm, ChatEnd } from "@/components/ActionForm";
import { Day, Field } from "@/components/office";
import { T } from "@/lib/i18n";
import { portalPage, type View } from "../gate";

export default function MessagesPage({ params }: PageProps<"/t/[token]/messages">) {
  return portalPage(params, (v) => <Messages {...v} />);
}

function Messages({ token, access, d }: View) {
  const unread = d.chat.some((m) => !m.fromTenant && !m.readAt);
  return (
    <>
      <div className="page-head">
        <h1><T k="nav.messages" /></h1>
        {access.officePhone && <a className="btn btn-quiet" href={`tel:${access.officePhone}`}><T k="portal.call" /></a>}
      </div>
      <section className="col">
        <h2 className="dash-h2"><bdi>{access.officeName}</bdi></h2>
        <p className="col-lede"><T k="portal.chatLede" /></p>
          <div className="chat">
            {d.chat.length === 0 && <p className="dash-muted"><T k="msg.startChat" /></p>}
            {d.chat.map((m) => (
              <div key={m.id} className={`bubble${m.fromTenant ? " is-mine" : ""}`}>
                <p className="pre">{m.body}</p>
                <small><bdi>{m.author}</bdi> · <Day at={m.createdAt} /></small>
              </div>
            ))}
            <ChatEnd key={d.chat.length} read={unread ? tenantRead.bind(null, token) : undefined} />
          </div>
          <ActionForm action={tenantMessage} submit="msg.send" hidden={{ token }} reset showOk={false} className="chat-form">
            <Field label="msg.write"><textarea name="body" rows={2} /></Field>
          </ActionForm>
      </section>
    </>
  );
}
