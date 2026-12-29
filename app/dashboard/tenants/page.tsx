import Link from "next/link";
import { Empty, OfficePage, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { riyadhDay } from "@/lib/office/context";
import { buildingText, unitText } from "@/lib/office/labels";
import { listContracts, listTenants } from "@/lib/office/properties";

type Props = PageProps<"/dashboard/tenants">;
export default function TenantsPage({ searchParams }: Props) {
  return (
    <OfficePage title="nav.tenants" lede="ten.lede">
      <Tenants searchParams={searchParams} />
    </OfficePage>
  );
}

async function Tenants({ searchParams }: Pick<Props, "searchParams">) {
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim();
  const { db, ctx } = await officeContext();
  const [tenants, contracts] = await Promise.all([listTenants(db, ctx), listContracts(db, ctx)]);
  const day = riyadhDay();
  const rows = tenants
    .map((t) => {
      const own = contracts.filter((c) => c.tenantId === t.id);
      return { ...t, lease: own.find((c) => c.startDate <= day && c.endDate >= day) ?? own.at(-1) };
    })
    .filter((t) => !q || [t.name, t.mobile, t.lease?.unitNumber].some((v) => v?.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <form className="search" role="search">
        <label className="form-field"><span className="form-label"><T k="ten.search" /></span><input name="q" defaultValue={q} /></label>
        <button className="btn btn-quiet" type="submit"><T k="ten.searchGo" /></button>
      </form>
      {rows.length === 0 && <Empty k="ten.empty" />}
      <ul className="rows">
        {rows.map((t) => (
          <li key={t.id}>
            <Link href={`/dashboard/tenants/${t.id}`} className="row">
              <span className="row-main">
                <b>{t.name}</b>
                <small><bdi dir="ltr">{t.mobile}</bdi>{t.lease && <> · <Two t={unitText(t.lease)} />, <Two t={buildingText(t.lease)} /></>}</small>
              </span>
              <span className="row-side"><span className={`st ${t.accessId ? "st-good" : "st-calm"}`}><T k={t.accessId ? "ten.hasLink" : "ten.noLink"} /></span></span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
