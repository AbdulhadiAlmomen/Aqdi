"use server";

import { APIError } from "better-auth/api";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/ActionForm";
import type { Db } from "@/db";
import { getAuth } from "@/lib/auth";
import { officeContext } from "@/lib/dal";
import type { MessageKey } from "@/lib/i18n";
import { OpError, type OfficeCtx } from "@/lib/office/context";
import * as fileOps from "@/lib/office/files";
import * as props from "@/lib/office/properties";
import * as team from "@/lib/office/team";
import * as work from "@/lib/office/work";

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
};
const texts = <K extends string>(form: FormData, ...names: K[]) => Object.fromEntries(names.map((n) => [n, text(form, n)])) as Record<K, string>;
const on = (form: FormData, name: string) => form.get(name) === "on" || form.get(name) === "1";

// Every action: check who's signed in, do the work inside their office, then refresh the page's data.
async function run(work: (db: Db, ctx: OfficeCtx) => Promise<unknown>, ok: MessageKey = "op.saved"): Promise<ActionState> {
  const { db, ctx } = await officeContext();
  try {
    await work(db, ctx);
  } catch (error) {
    if (error instanceof OpError) return { error: error.key };
    console.error("office action failed", error);
    return { error: "error.generic" };
  }
  refresh();
  return { ok };
}

type S = ActionState;

// ---- Buildings and units ----
const buildingInput = (f: FormData) => texts(f, "city", "district", "street", "buildingNumber", "postalCode", "deedNumber", "ownerId");
const unitInput = (f: FormData) => texts(f, "unitNumber", "unitType", "floor", "areaSqm");
export async function saveBuilding(_: S, f: FormData) {
  const id = text(f, "id");
  return run((db, ctx) => (id ? props.editBuilding(db, ctx, id, buildingInput(f)) : props.addBuilding(db, ctx, buildingInput(f))));
}
export async function removeBuilding(_: S, f: FormData) {
  const result = await run((db, ctx) => props.deleteBuilding(db, ctx, text(f, "id")));
  if (result.ok) redirect("/dashboard/buildings");
  return result;
}
export async function saveUnit(_: S, f: FormData) {
  const id = text(f, "id");
  return run((db, ctx) => (id ? props.editUnit(db, ctx, id, unitInput(f)) : props.addUnit(db, ctx, text(f, "buildingId"), unitInput(f))));
}
export async function removeUnit(_: S, f: FormData) {
  return run((db, ctx) => props.deleteUnit(db, ctx, text(f, "id")));
}

// The page being looked at is gone afterwards, so these go back to the list.
export async function removeContract(_: S, f: FormData) {
  const result = await run((db, ctx) => props.deleteContract(db, ctx, text(f, "id")));
  if (result.ok) redirect("/dashboard/contracts");
  return result;
}

// ---- Tenants ----
export async function removeTenant(_: S, f: FormData) {
  const result = await run((db, ctx) => props.deleteTenant(db, ctx, text(f, "id")));
  if (result.ok) redirect("/dashboard/tenants");
  return result;
}
export async function saveTenant(_: S, f: FormData) {
  return run((db, ctx) => props.editTenant(db, ctx, text(f, "id"), texts(f, "name", "mobile", "nationality")));
}
export async function createTenantLink(_: S, f: FormData) {
  return run((db, ctx) => props.makeTenantLink(db, ctx, text(f, "id")));
}
export async function stopTenantLink(_: S, f: FormData) {
  return run((db, ctx) => props.removeTenantLink(db, ctx, text(f, "id")));
}

// ---- Maintenance ----
// A photo or receipt sent with a form is checked before the record is written.
async function upload(db: Db, ctx: OfficeCtx, f: FormData, name: string) {
  const file = f.get(name);
  if (!fileOps.attached(file)) return null;
  if (await team.isDemoOffice(db, ctx.officeId)) throw new OpError("demo.fileOff");
  const up = await fileOps.readUpload(file);
  await fileOps.roomFor(db, ctx.officeId, up);
  return up;
}
export async function createRequest(_: S, f: FormData) {
  return run(async (db, ctx) => {
    const photo = await upload(db, ctx, f, "photo");
    if (photo && !photo.mime.startsWith("image/")) throw new OpError("op.photoOnly");
    const id = await work.addRequest(db, ctx, texts(f, "unitId", "category", "description", "preferredTime", "assigneeId"));
    if (photo) await fileOps.storeFile(db, ctx.officeId, ctx.name, "photo", photo, { requestId: id });
  });
}
export async function changeRequest(_: S, f: FormData) {
  return run(async (db, ctx) => {
    const id = text(f, "id");
    const photo = await upload(db, ctx, f, "photo");
    if (photo && !photo.mime.startsWith("image/")) throw new OpError("op.photoOnly");
    await work.updateRequest(db, ctx, id, texts(f, "status", "assigneeId", "scheduledFor", "note"));
    if (photo) await fileOps.storeFile(db, ctx.officeId, ctx.name, "photo", photo, { requestId: id });
  });
}

// ---- Tasks ----
export async function createTask(_: S, f: FormData) {
  return run((db, ctx) => work.addTask(db, ctx, texts(f, "title", "details", "assigneeId", "buildingId", "dueDate")));
}
export async function toggleTask(_: S, f: FormData) {
  return run((db, ctx) => work.setTaskDone(db, ctx, text(f, "id"), on(f, "done")));
}
export async function removeTask(_: S, f: FormData) {
  return run((db, ctx) => work.deleteTask(db, ctx, text(f, "id")));
}

// ---- Messages ----
export async function publishAnnouncement(_: S, f: FormData) {
  return run((db, ctx) => work.addAnnouncement(db, ctx, texts(f, "title", "body", "buildingId")), "msg.published");
}
export async function removeAnnouncement(_: S, f: FormData) {
  return run((db, ctx) => work.deleteAnnouncement(db, ctx, text(f, "id")));
}
export async function sendChat(_: S, f: FormData) {
  return run((db, ctx) => work.sendMessage(db, ctx, text(f, "tenantId"), text(f, "body")));
}
export async function readChat(tenantId: string) {
  await run((db, ctx) => work.markChatRead(db, ctx, tenantId));
}

// ---- Renewals and move-outs ----
export async function offerRenewal(_: S, f: FormData) {
  return run((db, ctx) => props.sendOffer(db, ctx, text(f, "contractId"), texts(f, "newRent", "newStart", "newEnd", "note")));
}
export async function acceptOffer(_: S, f: FormData) {
  return run((db, ctx) => props.setOfferStatus(db, ctx, text(f, "id"), "accepted"));
}
export async function withdrawOffer(_: S, f: FormData) {
  return run((db, ctx) => props.setOfferStatus(db, ctx, text(f, "id"), "withdrawn"));
}
export async function beginMoveOut(_: S, f: FormData) {
  return run((db, ctx) => props.startMoveOut(db, ctx, text(f, "contractId"), text(f, "date")));
}
export async function saveMoveOut(_: S, f: FormData) {
  return run((db, ctx) =>
    props.updateMoveOut(db, ctx, text(f, "id"), { inspected: on(f, "inspected"), keysReturned: on(f, "keysReturned"), depositSettled: on(f, "depositSettled"), ejarClosed: on(f, "ejarClosed") }),
  );
}
export async function stopMoveOut(_: S, f: FormData) {
  return run((db, ctx) => props.cancelMoveOut(db, ctx, text(f, "id")));
}

// ---- Costs, owners and approvals ----
export async function createCost(_: S, f: FormData) {
  return run(async (db, ctx) => {
    const receipt = await upload(db, ctx, f, "receipt");
    const id = await work.addCost(db, ctx, { ...texts(f, "category", "description", "vendor", "amount", "costDate", "buildingId", "requestId"), needsApproval: on(f, "needsApproval") });
    if (receipt) await fileOps.storeFile(db, ctx.officeId, ctx.name, "receipt", receipt, { costId: id });
  });
}
export async function removeCost(_: S, f: FormData) {
  return run((db, ctx) => work.deleteCost(db, ctx, text(f, "id")));
}
export async function approveCost(_: S, f: FormData) {
  return run((db, ctx) => work.decideCost(db, ctx, text(f, "id"), true));
}
export async function rejectCost(_: S, f: FormData) {
  return run((db, ctx) => work.decideCost(db, ctx, text(f, "id"), false));
}
export async function askOwner(_: S, f: FormData) {
  return run((db, ctx) => work.makeApprovalLink(db, ctx, text(f, "id")));
}
export async function saveOwner(_: S, f: FormData) {
  return run((db, ctx) => props.saveOwner(db, ctx, text(f, "id") || null, texts(f, "name", "mobile", "note")));
}
export async function removeOwner(_: S, f: FormData) {
  return run((db, ctx) => props.deleteOwner(db, ctx, text(f, "id")));
}

// ---- Documents ----
export async function uploadDocument(_: S, f: FormData) {
  return run(async (db, ctx) => {
    const up = await upload(db, ctx, f, "file");
    if (!up) throw new OpError("error.required");
    await fileOps.addDocument(db, ctx, { ...texts(f, "kind", "tenantId", "buildingId"), shared: on(f, "shared") }, up);
  });
}
export async function removeFile(_: S, f: FormData) {
  return run((db, ctx) => fileOps.deleteFile(db, ctx, text(f, "id")));
}

// ---- Team and settings ----
export async function inviteMember(_: S, f: FormData): Promise<ActionState> {
  const { db, ctx } = await officeContext();
  try {
    const token = await team.createInvite(db, ctx, text(f, "role"));
    refresh();
    return { token };
  } catch (error) {
    if (error instanceof OpError) return { error: error.key };
    console.error("invite failed", error);
    return { error: "error.generic" };
  }
}
export async function dropInvite(_: S, f: FormData) {
  return run((db, ctx) => team.cancelInvite(db, ctx, text(f, "id")));
}
export async function changeMember(_: S, f: FormData) {
  return run((db, ctx) => team.updateMember(db, ctx, text(f, "id"), { role: text(f, "role"), buildingIds: f.getAll("buildings").map(String) }));
}
export async function dropMember(_: S, f: FormData) {
  return run((db, ctx) => team.removeMember(db, ctx, text(f, "id")));
}
export async function saveSettings(_: S, f: FormData) {
  return run(async (db, ctx) => {
    await team.notInDemo(db, ctx.officeId);
    await props.saveOffice(db, ctx, texts(f, "name", "phone", "city", "approvalLimit"));
  });
}
export async function changePassword(_: S, f: FormData) {
  return run(async (db, ctx) => {
    await team.notInDemo(db, ctx.officeId);
    const currentPassword = String(f.get("current") ?? "");
    const newPassword = String(f.get("new") ?? "");
    if (!currentPassword || !newPassword) throw new OpError("error.required");
    if (newPassword.length < 8) throw new OpError("error.passwordShort");
    if (newPassword.length > 128) throw new OpError("error.passwordLong");
    try {
      await getAuth().api.changePassword({ body: { currentPassword, newPassword, revokeOtherSessions: true }, headers: await headers() });
    } catch (error) {
      if (error instanceof APIError && (error.body as { code?: string } | undefined)?.code === "INVALID_PASSWORD") throw new OpError("op.wrongPassword");
      throw error;
    }
  }, "set.passwordDone");
}
