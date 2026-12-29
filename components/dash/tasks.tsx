import Link from "next/link";
import type { ReactNode } from "react";
import { createTask, removeTask, toggleTask } from "@/app/actions/office";
import { ActionForm, DateInput, Select } from "@/components/ActionForm";
import { DualDate } from "@/components/DualDate";
import { Field, Reveal, Start, Two } from "@/components/office";
import { officeContext } from "@/lib/dal";
import { T, type MessageKey } from "@/lib/i18n";
import { addDays, riyadhDay } from "@/lib/office/context";
import { both, buildingOptions, buildingText, people } from "@/lib/office/labels";
import { listBuildings } from "@/lib/office/properties";
import { listMembers, listRequests, listTasks } from "@/lib/office/work";

// Finished tasks stay folded.
const Group = ({ k, n, children }: { k: MessageKey; n: number; children: ReactNode }) =>
  k === "task.done" ? (
    <details className="fold"><summary><T k={k} /> ({n})</summary>{children}</details>
  ) : (
    <div className="group"><h3><T k={k} /></h3>{children}</div>
  );

export async function Tasks({ searchParams }: Pick<PageProps<"/dashboard/maintenance">, "searchParams">) {
  const { add } = await searchParams;
  const { db, ctx } = await officeContext();
  const [tasks, requests, members, buildings] = await Promise.all([listTasks(db, ctx), listRequests(db, ctx), listMembers(db, ctx), listBuildings(db, ctx)]);
  const day = riyadhDay();
  const week = addDays(day, 7);
  // Booked maintenance visits sit on the same list, so a day shows everything the team has on.
  const visits = requests
    .filter((r) => r.scheduledFor && r.status !== "done" && r.status !== "cancelled")
    .map((r) => ({ id: r.id, title: r.description, details: null, dueDate: r.scheduledFor!, doneAt: null, assigneeName: r.assigneeName, buildingNumber: r.buildingNumber, district: r.district, visit: true }));
  const all = [...tasks.map((t) => ({ ...t, visit: false })), ...visits].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const open = all.filter((t) => !t.doneAt);
  const groups: [MessageKey, typeof all][] = [
    ["task.late", open.filter((t) => t.dueDate < day)],
    ["task.today", open.filter((t) => t.dueDate === day)],
    ["task.week", open.filter((t) => t.dueDate > day && t.dueDate <= week)],
    ["task.later", open.filter((t) => t.dueDate > week)],
    ["task.done", all.filter((t) => t.doneAt).reverse().slice(0, 20)],
  ];

  return (
    <>
      <Reveal label="task.add" open={add === "task"}>
        <ActionForm action={createTask} submit="task.save" reset>
          <Field label="task.title" wide><input name="title" /></Field>
          <Field label="req.assignee"><Select name="assigneeId" options={people(members)} empty={both("common.none")} defaultValue={ctx.memberId} /></Field>
          <Field label="task.due"><DateInput name="dueDate" defaultValue={day} /></Field>
          <Field label="common.building" optional><Select name="buildingId" options={buildingOptions(buildings)} empty={both("common.noBuilding")} /></Field>
          <Field label="task.details" optional wide><textarea name="details" rows={2} /></Field>
        </ActionForm>
      </Reveal>
      {all.length === 0 && <Start k="task.empty" steps={["task.how1", "task.how2", "task.how3"]} />}
      {groups.filter(([, list]) => list.length).map(([k, list]) => (
        <Group key={k} k={k} n={list.length}>
          <ul className="rows">
            {list.map((t) => (
              <li key={t.id} className={`row${t.doneAt ? " is-done" : ""}`}>
                <span className="row-main">
                  <b>{t.title}</b>
                  {t.details && <small>{t.details}</small>}
                  <small>
                    {t.assigneeName ?? <T k="common.none" />} · <DualDate iso={t.dueDate} />
                    {t.buildingNumber && <> · <Two t={buildingText(t)} /></>}
                  </small>
                </span>
                <span className="row-side is-actions">
                  {t.visit ? (
                    <Link className="btn btn-quiet btn-sm" href={`/dashboard/maintenance/${t.id}`}><T k="task.visit" /></Link>
                  ) : (
                    <>
                      <ActionForm action={toggleTask} hidden={{ id: t.id, done: t.doneAt ? "0" : "1" }} submit={t.doneAt ? "task.reopen" : "task.markDone"} quiet small showOk={false} />
                      <ActionForm action={removeTask} hidden={{ id: t.id }} submit="common.delete" quiet small confirm showOk={false} />
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Group>
      ))}
    </>
  );
}
