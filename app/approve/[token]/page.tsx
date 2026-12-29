import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ownerApprove, ownerReject } from "@/app/actions/portal";
import { ActionForm } from "@/components/ActionForm";
import { AuthShell } from "@/components/AuthShell";
import { DualDate } from "@/components/DualDate";
import { Sar, Two } from "@/components/office";
import { getDb } from "@/db";
import { T } from "@/lib/i18n";
import { buildingText } from "@/lib/office/labels";
import { costByToken } from "@/lib/office/work";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

type Props = PageProps<"/approve/[token]">;
export default function ApprovePage({ params }: Props) {
  return (
    <AuthShell>
      <Suspense fallback={<p><T k="dashboard.loading" /></p>}>
        <Approve params={params} />
      </Suspense>
    </AuthShell>
  );
}

async function Approve({ params }: Pick<Props, "params">) {
  const { token } = await params;
  await connection();
  const c = await costByToken(getDb(), token);
  if (!c) return <p><T k="approve.bad" /></p>;
  return (
    <>
      <h1><T k="approve.title" /></h1>
      <p><T k="approve.from" vars={{ office: c.officeName }} /></p>
      <div className="approve-box">
        <b className="dash-big"><Sar n={c.amount} /></b>
        <p>{c.description}</p>
        <small>
          <T k={`cost.cat.${c.category}`} />
          {c.vendor && ` · ${c.vendor}`}
          {c.buildingNumber && <> · <Two t={buildingText(c)} /></>}
        </small>
        <small><DualDate iso={c.costDate} /></small>
      </div>
      {c.status === "pending" ? (
        <div className="dash-actions is-center">
          <ActionForm action={ownerApprove} hidden={{ token }} submit="own.approve" showOk={false} />
          <ActionForm action={ownerReject} hidden={{ token }} submit="own.reject" quiet showOk={false} />
        </div>
      ) : (
        <p className="notice"><T k={c.status === "rejected" ? "approve.no" : "approve.yes"} /></p>
      )}
    </>
  );
}
