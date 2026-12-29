import { Suspense, type ReactNode } from "react";
import { logOut } from "@/app/actions/auth";
import { DashNav } from "@/components/DashNav";
import { SiteHeader } from "@/components/SiteHeader";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { badges } from "@/lib/office/work";

// Every office page: header with log out, the sections sidebar (start side: right in Arabic,
// left in English), and the page itself.
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader>
        <form action={logOut}>
          <button className="btn btn-text" type="submit">
            <T k="dashboard.logout" />
          </button>
        </form>
      </SiteHeader>
      <div className="wrap dash-shell">
        <Suspense fallback={<aside className="side-nav" />}>
          <Nav />
        </Suspense>
        <main className="dash">{children}</main>
      </div>
    </>
  );
}

async function Nav() {
  const { db, ctx } = await officeContext();
  return <DashNav admin={ctx.role === "admin"} badges={await badges(db, ctx)} />;
}
