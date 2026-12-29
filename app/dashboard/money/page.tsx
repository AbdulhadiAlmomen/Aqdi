import Link from "next/link";
import { Costs } from "@/components/dash/costs";
import { Rent } from "@/components/dash/rent";
import { Col, Duo, PageHead, Sar } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { riyadhDay } from "@/lib/office/context";
import { expectedRent } from "@/lib/office/reports";
import { listCosts } from "@/lib/office/work";

export default async function MoneyPage({ searchParams }: PageProps<"/dashboard/money">) {
  const { add } = await searchParams;
  const { db, ctx } = await officeContext();
  const [months, costs] = await Promise.all([expectedRent(db, ctx), listCosts(db, ctx)]);
  const day = riyadhDay();
  const spent = (prefix: string) => costs.filter((c) => (c.status === "logged" || c.status === "approved") && c.costDate.startsWith(prefix)).reduce((n, c) => n + Number(c.amount), 0);
  return (
    <>
      <PageHead title="nav.money" action={ctx.role === "admin" && <Link href="/dashboard/reports" className="btn btn-quiet"><T k="nav.reports" /></Link>} />
      <div className="dash-stats">
        <div className="dash-card"><h2><T k="money.rent12" /></h2><p className="dash-big"><Sar n={months.reduce((n, m) => n + m.total, 0)} /></p></div>
        <div className="dash-card"><h2><T k="money.costsMonth" /></h2><p className={`dash-big${spent(day.slice(0, 7)) ? " neg" : ""}`}><Sar n={-spent(day.slice(0, 7))} /></p></div>
        <div className="dash-card"><h2><T k="money.costsYear" /></h2><p className={`dash-big${spent(day.slice(0, 4)) ? " neg" : ""}`}><Sar n={-spent(day.slice(0, 4))} /></p></div>
      </div>
      <Duo tint="money">
        <Col title="nav.rent" lede="rent.ejarNote"><Rent /></Col>
        <Col title="nav.services" lede="cost.lede"><Costs open={add === "cost"} /></Col>
      </Duo>
    </>
  );
}
