import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { tenantLogOut } from "@/app/actions/portal";
import { TenantNav } from "@/components/DashNav";
import { LangToggle } from "@/components/LangToggle";
import { LogoMark } from "@/components/LogoMark";
import { SiteHeader } from "@/components/SiteHeader";
import { getDb } from "@/db";
import { T } from "@/lib/i18n";
import { portalTenant, portalUnread } from "@/lib/office/portal";

// The link is private: keep it out of search engines, and out of the address other sites are told.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

type Props = LayoutProps<"/t/[token]">;
const Loading = () => <div className="skel" aria-hidden="true"><i /><i /><i /></div>;

export default function TenantLayout({ params, children }: Props) {
  return <Suspense fallback={<main className="wrap portal"><Loading /></main>}><Frame params={params}>{children}</Frame></Suspense>;
}

// The office's frame (app/dashboard/layout.tsx) with the tenant's pages. Until the digits are
// confirmed there is only the page itself, which asks for them (portalPage in ./gate.tsx).
async function Frame({ params, children }: { params: Props["params"]; children: ReactNode }) {
  const { token } = await params;
  const { access, open } = await portalTenant(token);
  if (!access || !open) return <><SiteHeader /><main className="wrap portal">{children}</main></>;
  return (
    <div className="dash-shell">
      <aside className="side is-tenant" role="navigation" aria-label="Aqdi">
        <Link href={`/t/${token}`} className="logo"><LogoMark /><T k="brand" /></Link>
        <TenantNav token={token} unread={await portalUnread(getDb(), access)} />
        <div className="side-foot">
          <LangToggle />
          <form action={tenantLogOut}>
            <button className="btn btn-text" type="submit"><T k="dashboard.logout" /></button>
          </form>
        </div>
      </aside>
      <main className="dash tenant">
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </main>
    </div>
  );
}
