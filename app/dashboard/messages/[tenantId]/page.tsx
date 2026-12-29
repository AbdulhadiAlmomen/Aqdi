import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { readChat, sendChat } from "@/app/actions/office";
import { ActionForm, ChatEnd } from "@/components/ActionForm";
import { Day, Field } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { listTenants } from "@/lib/office/properties";
import { listMessages } from "@/lib/office/work";

type Props = PageProps<"/dashboard/messages/[tenantId]">;
export default function ChatPage({ params }: Props) {
  return (
    <>
      <p className="back"><Link href="/dashboard/messages"><T k="msg.back" /></Link></p>
      <Suspense fallback={<p className="dash-loading"><T k="dashboard.loading" /></p>}>
        <Chat params={params} />
      </Suspense>
    </>
  );
}

async function Chat({ params }: Pick<Props, "params">) {
  const { tenantId } = await params;
  const { db, ctx } = await officeContext();
  const tenant = (await listTenants(db, ctx)).find((t) => t.id === tenantId);
  if (!tenant) notFound();
  const messages = await listMessages(db, ctx, tenantId);
  const unread = messages.some((m) => m.fromTenant && !m.readAt);
  return (
    <>
      <h1><Link href={`/dashboard/tenants/${tenant.id}`} className="plain-link">{tenant.name}</Link></h1>
      <div className="dash-card">
        <div className="chat">
          {messages.length === 0 && <p className="dash-muted"><T k="msg.startChat" /></p>}
          {messages.map((m) => (
            <div key={m.id} className={`bubble${m.fromTenant ? "" : " is-mine"}`}>
              <p className="pre">{m.body}</p>
              <small>{m.author} · <Day at={m.createdAt} /></small>
            </div>
          ))}
          <ChatEnd key={messages.length} read={unread ? readChat.bind(null, tenantId) : undefined} />
        </div>
        <ActionForm action={sendChat} submit="msg.send" hidden={{ tenantId }} reset showOk={false} className="chat-form">
          <Field label="msg.write"><textarea name="body" rows={2} /></Field>
        </ActionForm>
      </div>
    </>
  );
}
