import { cache, Suspense, type ReactNode } from "react";
import { logOut } from "@/app/actions/auth";
import { DashNav, SectionHead } from "@/components/DashNav";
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
        <main className="dash">
          <Suspense fallback={<div className="page-head is-loading" />}>
            <Head />
          </Suspense>
          {children}
        </main>
      </div>
    </>
  );
}

const navProps = cache(async () => {
  const { db, ctx } = await officeContext();
  return { admin: ctx.role === "admin", badges: await badges(db, ctx) };
});
const Nav = async () => <DashNav {...await navProps()} />;
const Head = async () => <SectionHead {...await navProps()} />;
