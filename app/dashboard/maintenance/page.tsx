import Link from "next/link";
import { createRequest } from "@/app/actions/office";
import { ActionForm, Select } from "@/components/ActionForm";
import { Tasks } from "@/components/dash/tasks";
import { Col, ColLink, Day, Duo, Empty, Field, PageHead, Reveal, Start, Status, Tabs, Two } from "@/components/office";
import { REQUEST_CATEGORIES } from "@/db/schema";
import { officeContext } from "@/lib/dal";
import { T } from "@/lib/i18n";
import { both, buildingText, optionsOf, people, unitText } from "@/lib/office/labels";
import { listBuildings, listUnits } from "@/lib/office/properties";
import { listMembers, listRequests } from "@/lib/office/work";

type Props = PageProps<"/dashboard/maintenance">;
export default function MaintenancePage({ searchParams }: Props) {
  return (
    <>
      <PageHead title="nav.work" />
      <Duo tint="work">
        <Col title="nav.maintenance" lede="req.lede"><Requests searchParams={searchParams} /></Col>
        <Col title="nav.tasks" lede="task.lede"><Tasks searchParams={searchParams} /></Col>
      </Duo>
    </>
  );
}

async function Requests({ searchParams }: Pick<Props, "searchParams">) {
  const { show: picked, add } = await searchParams;
  const show = picked === "done" ? "done" : "open";
  const { db, ctx } = await officeContext();
  const [requests, units, buildings, members] = await Promise.all([listRequests(db, ctx), listUnits(db, ctx), listBuildings(db, ctx), listMembers(db, ctx)]);
  const closed = (s: string) => s === "done" || s === "cancelled";
  const open = requests.filter((r) => !closed(r.status));
  const rows = show === "open" ? open : requests.filter((r) => closed(r.status));
  const unitOptions = units.map((u) => {
    const [a, b] = [unitText(u), buildingText(buildings.find((x) => x.id === u.buildingId)!)];
    return { value: u.id, ar: `${a.ar}، ${b.ar}`, en: `${a.en}, ${b.en}` };
  });

  return (
    <>
      {units.length === 0 && !ctx.scope && <ColLink href="/dashboard/buildings" k="bld.add" />}
      {units.length > 0 && <Reveal label="req.add" open={add === "request"}>
        <ActionForm action={createRequest} submit="req.save" reset>
          <Field label="req.unit"><Select name="unitId" options={unitOptions} empty={both("common.choose")} /></Field>
          <Field label="req.category"><Select name="category" options={optionsOf("req.cat", REQUEST_CATEGORIES)} empty={both("common.choose")} /></Field>
          <Field label="req.description" wide><textarea name="description" rows={3} /></Field>
          <Field label="req.preferred" optional><input name="preferredTime" /></Field>
          <Field label="req.assignee" optional><Select name="assigneeId" options={people(members)} empty={both("common.none")} /></Field>
          <Field label="common.photo" optional><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" /></Field>
        </ActionForm>
      </Reveal>}
      {requests.length > open.length && <Tabs
        current={show}
        items={[
          { value: "open", href: "/dashboard/maintenance", label: <><T k="req.open" /> ({open.length})</> },
          { value: "done", href: "/dashboard/maintenance?show=done", label: <><T k="req.st.done" /> ({requests.length - open.length})</> },
        ]}
      />}
      {units.length === 0 && <p className="need"><T k="req.needUnit" /></p>}
      {requests.length === 0 ? <Start k="req.none" steps={["req.how1", "req.how2", "req.how3"]} /> : rows.length === 0 && <Empty k="req.empty" />}
      <ul className="rows">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/dashboard/maintenance/${r.id}`} className="row">
              <span className="row-main">
                <b>{r.description}</b>
                <small>
                  <Two t={unitText(r)} />, <Two t={buildingText(r)} /> · {r.assigneeName ?? <T k="common.none" />}
                </small>
              </span>
              <span className="row-side">
                <Status k={`req.st.${r.status}`} value={r.status} />
                <small><Day at={r.createdAt} /></small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
