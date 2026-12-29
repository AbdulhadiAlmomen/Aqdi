import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinForm } from "@/components/AuthForms";
import { AuthShell } from "@/components/AuthShell";
import { getDb } from "@/db";
import { T } from "@/lib/i18n";
import { findInvite } from "@/lib/office/team";
import { connection } from "next/server";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

type Props = PageProps<"/join/[token]">;
export default function JoinPage({ params }: Props) {
  return (
    <AuthShell>
      <Suspense fallback={<p><T k="dashboard.loading" /></p>}>
        <Join params={params} />
      </Suspense>
    </AuthShell>
  );
}

async function Join({ params }: Pick<Props, "params">) {
  const { token } = await params;
  await connection();
  const invite = await findInvite(getDb(), token);
  if (!invite) return <p><T k="join.invalid" /></p>;
  return (
    <>
      <h1><T k="join.title" vars={{ office: invite.officeName }} /></h1>
      <p><T k="join.subtitle" /></p>
      <JoinForm token={token} />
    </>
  );
}
