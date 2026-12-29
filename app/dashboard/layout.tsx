import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { logOut } from "@/app/actions/auth";
import { DashNav } from "@/components/DashNav";
import { LangToggle } from "@/components/LangToggle";
import { LogoMark } from "@/components/LogoMark";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { badges } from "@/lib/office/work";

// Every office page: a full-height side panel (right in Arabic, left in English) and the page.
// The one <Suspense> around the page stays mounted between pages, so after a click the old page
// stays put until the new one is complete, instead of flashing a loading message.
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="dash-shell">
      <aside className="side" role="navigation" aria-label="Aqdi">
        <Link href="/dashboard" className="logo"><LogoMark /><T k="brand" /></Link>
        <Suspense fallback={<ul />}>
          <Nav />
        </Suspense>
        <div className="side-foot">
          <LangToggle />
          <form action={logOut}>
            <button className="btn btn-text" type="submit"><T k="dashboard.logout" /></button>
          </form>
        </div>
      </aside>
      <main className="dash">
        <Suspense fallback={<div className="skel" aria-hidden="true"><i /><i /><i /></div>}>{children}</Suspense>
      </main>
    </div>
  );
}

async function Nav() {
  const { db, ctx } = await officeContext();
  return <DashNav admin={ctx.role === "admin"} badges={await badges(db, ctx)} />;
}
