import { and, asc, count, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  announcements, buildings, chatMessages, contracts, costs, COST_CATEGORIES, files, maintenanceRequests, memberships, offices, owners,
  REQUEST_CATEGORIES, REQUEST_STATUSES, requestEvents, tasks, tenants, units, users,
} from "@/db/schema";
import { decryptText, hashToken, newToken } from "@/lib/crypto";
import { inScope, OpError, ownBuilding, ownMember, ownTenant, ownUnit, requireAdmin, riyadhDay, tenantInScope, type OfficeCtx } from "./context";
import { isDate } from "./properties";

const MAX_TEXT = 2000;
export function cleanText(s: string, max = MAX_TEXT) {
  const v = s.trim();
  if (!v) throw new OpError("error.required");
  if (v.length > max) throw new OpError("op.textTooLong");
  return v;
}
export function oneOf<T extends string>(list: readonly T[], v: string): T {
  if (!(list as readonly string[]).includes(v)) throw new OpError("error.required");
  return v as T;
}

export function listMembers(db: Db, ctx: OfficeCtx) {
  return db
    .select({ id: memberships.id, role: memberships.role, name: users.name, email: users.email })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.officeId, ctx.officeId))
    .orderBy(asc(memberships.createdAt));
}

// ---- Maintenance ----

export function listRequests(db: Db, ctx: OfficeCtx, only: { id?: string; tenantId?: string } = {}) {
  return db
    .select({
      id: maintenanceRequests.id, category: maintenanceRequests.category, description: maintenanceRequests.description, preferredTime: maintenanceRequests.preferredTime,
      status: maintenanceRequests.status, assigneeId: maintenanceRequests.assigneeId, assigneeName: users.name, scheduledFor: maintenanceRequests.scheduledFor,
      rating: maintenanceRequests.rating, ratingNote: maintenanceRequests.ratingNote, completedAt: maintenanceRequests.completedAt, createdAt: maintenanceRequests.createdAt,
      unitId: units.id, unitNumber: units.unitNumber, unitType: units.unitType, buildingId: buildings.id, buildingNumber: buildings.buildingNumber, district: buildings.district,
      tenantId: tenants.id, tenantName: tenants.name, tenantMobile: tenants.mobile,
    })
    .from(maintenanceRequests)
    .innerJoin(units, eq(units.id, maintenanceRequests.unitId))
    .innerJoin(buildings, eq(buildings.id, units.buildingId))
    .leftJoin(tenants, eq(tenants.id, maintenanceRequests.tenantId))
    .leftJoin(memberships, eq(memberships.id, maintenanceRequests.assigneeId))
    .leftJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        eq(maintenanceRequests.officeId, ctx.officeId),
        inScope(ctx, buildings.id),
        only.id ? eq(maintenanceRequests.id, only.id) : undefined,
        only.tenantId ? eq(maintenanceRequests.tenantId, only.tenantId) : undefined,
      ),
    )
    .orderBy(desc(maintenanceRequests.createdAt));
}
export type RequestRow = Awaited<ReturnType<typeof listRequests>>[number];

export async function getRequest(db: Db, ctx: OfficeCtx, id: string) {
  const [row] = await listRequests(db, ctx, { id });
  if (!row) return null;
  const [events, photos, requestCosts] = await Promise.all([
    db.select().from(requestEvents).where(eq(requestEvents.requestId, id)).orderBy(asc(requestEvents.createdAt)),
    db.select({ id: files.id, name: files.name, mime: files.mime }).from(files).where(and(eq(files.requestId, id), eq(files.officeId, ctx.officeId))).orderBy(asc(files.createdAt)),
    db.select({ id: costs.id, description: costs.description, amount: costs.amount, status: costs.status }).from(costs).where(and(eq(costs.requestId, id), eq(costs.officeId, ctx.officeId))),
  ]);
  return { ...row, events, photos, costs: requestCosts };
}

// The tenant living in a unit today, if any.
export async function currentTenantOf(db: Db, unitId: string) {
  const day = riyadhDay();
  const [row] = await db
    .select({ tenantId: contracts.tenantId })
    .from(contracts)
    .where(and(eq(contracts.unitId, unitId), sql`${contracts.startDate} <= ${day}`, sql`${contracts.endDate} >= ${day}`))
    .limit(1);
  return row?.tenantId ?? null;
}

export async function addRequest(
  db: Db, ctx: OfficeCtx,
  v: { unitId: string; category: string; description: string; preferredTime?: string; assigneeId?: string; tenantId?: string },
) {
  await ownUnit(db, ctx, v.unitId);
  const category = oneOf(REQUEST_CATEGORIES, v.category);
  const description = cleanText(v.description);
  if (v.assigneeId) await ownMember(db, ctx, v.assigneeId);
  const status = v.assigneeId ? "assigned" : "new";
  return db.transaction(async (tx) => {
    const [r] = await tx
      .insert(maintenanceRequests)
      .values({
        officeId: ctx.officeId, unitId: v.unitId, tenantId: v.tenantId ?? (await currentTenantOf(tx as unknown as Db, v.unitId)), category, description,
        preferredTime: v.preferredTime?.trim().slice(0, 200) || null, assigneeId: v.assigneeId || null, status,
      })
      .returning({ id: maintenanceRequests.id });
    await tx.insert(requestEvents).values({ officeId: ctx.officeId, requestId: r.id, actor: ctx.name, status });
    return r.id;
  });
}

export async function updateRequest(db: Db, ctx: OfficeCtx, id: string, v: { status: string; assigneeId: string; scheduledFor: string; note: string }) {
  const [before] = await listRequests(db, ctx, { id });
  if (!before) throw new OpError("op.notFound");
  let status = oneOf(REQUEST_STATUSES, v.status);
  if (v.assigneeId) await ownMember(db, ctx, v.assigneeId);
  if (v.scheduledFor && !isDate(v.scheduledFor)) throw new OpError("flag.dateFormat");
  if (v.note.length > MAX_TEXT) throw new OpError("op.textTooLong");
  // Choosing who does it is what moves a new request along.
  if (status === "new" && v.assigneeId) status = "assigned";
  const changed = status !== before.status;
  const reassigned = (v.assigneeId || null) !== before.assigneeId;
  const note = v.note.trim() || null;
  await db.transaction(async (tx) => {
    await tx
      .update(maintenanceRequests)
      .set({
        status, assigneeId: v.assigneeId || null, scheduledFor: v.scheduledFor || null,
        completedAt: status === "done" ? (before.completedAt ?? new Date()) : null,
      })
      .where(eq(maintenanceRequests.id, id));
    if (changed || note || reassigned) {
      await tx.insert(requestEvents).values({ officeId: ctx.officeId, requestId: id, actor: ctx.name, status: changed || reassigned ? status : null, note });
    }
  });
}

// ---- Tasks ----

export function listTasks(db: Db, ctx: OfficeCtx) {
  return db
    .select({
      id: tasks.id, title: tasks.title, details: tasks.details, dueDate: tasks.dueDate, doneAt: tasks.doneAt, createdBy: tasks.createdBy,
      assigneeId: tasks.assigneeId, assigneeName: users.name, buildingNumber: buildings.buildingNumber, district: buildings.district,
    })
    .from(tasks)
    .leftJoin(buildings, eq(buildings.id, tasks.buildingId))
    .leftJoin(memberships, eq(memberships.id, tasks.assigneeId))
    .leftJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(tasks.officeId, ctx.officeId), ctx.scope ? or(eq(tasks.assigneeId, ctx.memberId), inScope(ctx, tasks.buildingId)) : undefined))
    .orderBy(asc(tasks.dueDate), asc(tasks.createdAt));
}

export async function addTask(db: Db, ctx: OfficeCtx, v: { title: string; details: string; assigneeId: string; buildingId: string; dueDate: string }) {
  const title = cleanText(v.title, 200);
  if (!isDate(v.dueDate)) throw new OpError("flag.dateFormat");
  if (v.assigneeId) await ownMember(db, ctx, v.assigneeId);
  if (v.buildingId) await ownBuilding(db, ctx, v.buildingId);
  await db.insert(tasks).values({
    officeId: ctx.officeId, title, details: v.details.trim().slice(0, MAX_TEXT) || null, assigneeId: v.assigneeId || (ctx.scope ? ctx.memberId : null),
    buildingId: v.buildingId || null, dueDate: v.dueDate, createdBy: ctx.name,
  });
}

async function ownTask(db: Db, ctx: OfficeCtx, id: string) {
  const row = (await listTasks(db, ctx)).find((t) => t.id === id);
  if (!row) throw new OpError("op.notFound");
  return row;
}
export async function setTaskDone(db: Db, ctx: OfficeCtx, id: string, done: boolean) {
  await ownTask(db, ctx, id);
  await db.update(tasks).set({ doneAt: done ? new Date() : null }).where(eq(tasks.id, id));
}
export async function deleteTask(db: Db, ctx: OfficeCtx, id: string) {
  await ownTask(db, ctx, id);
  await db.delete(tasks).where(eq(tasks.id, id));
}

// ---- Announcements and conversations ----

export function listAnnouncements(db: Db, ctx: OfficeCtx) {
  return db
    .select({ id: announcements.id, title: announcements.title, body: announcements.body, createdBy: announcements.createdBy, createdAt: announcements.createdAt, buildingId: announcements.buildingId, buildingNumber: buildings.buildingNumber, district: buildings.district })
    .from(announcements)
    .leftJoin(buildings, eq(buildings.id, announcements.buildingId))
    .where(and(eq(announcements.officeId, ctx.officeId), ctx.scope ? or(isNull(announcements.buildingId), inScope(ctx, announcements.buildingId)) : undefined))
    .orderBy(desc(announcements.createdAt))
    .limit(50);
}

export async function addAnnouncement(db: Db, ctx: OfficeCtx, v: { title: string; body: string; buildingId: string }) {
  if (v.buildingId) await ownBuilding(db, ctx, v.buildingId);
  else if (ctx.scope) throw new OpError("op.pickBuilding");
  await db.insert(announcements).values({ officeId: ctx.officeId, buildingId: v.buildingId || null, title: cleanText(v.title, 200), body: cleanText(v.body), createdBy: ctx.name });
}

export async function deleteAnnouncement(db: Db, ctx: OfficeCtx, id: string) {
  if (!(await listAnnouncements(db, ctx)).some((a) => a.id === id && (a.buildingId || !ctx.scope))) throw new OpError("op.notFound");
  await db.delete(announcements).where(eq(announcements.id, id));
}

// Tenants with their last message and how many of theirs the office hasn't opened.
export async function listChats(db: Db, ctx: OfficeCtx) {
  const people = await db.select({ id: tenants.id, name: tenants.name }).from(tenants).where(and(eq(tenants.officeId, ctx.officeId), tenantInScope(ctx))).orderBy(asc(tenants.name));
  if (!people.length) return [];
  const rows = await db
    .select()
    .from(chatMessages)
    .where(and(eq(chatMessages.officeId, ctx.officeId), inArray(chatMessages.tenantId, people.map((p) => p.id))))
    .orderBy(desc(chatMessages.createdAt));
  return people
    .map((p) => {
      const mine = rows.filter((r) => r.tenantId === p.id);
      return { ...p, last: mine[0] ?? null, unread: mine.filter((m) => m.fromTenant && !m.readAt).length };
    })
    .sort((a, b) => (b.last?.createdAt.getTime() ?? 0) - (a.last?.createdAt.getTime() ?? 0));
}

export async function listMessages(db: Db, ctx: OfficeCtx, tenantId: string) {
  await ownTenant(db, ctx, tenantId);
  return db.select().from(chatMessages).where(and(eq(chatMessages.officeId, ctx.officeId), eq(chatMessages.tenantId, tenantId))).orderBy(asc(chatMessages.createdAt));
}

export async function sendMessage(db: Db, ctx: OfficeCtx, tenantId: string, body: string) {
  await ownTenant(db, ctx, tenantId);
  await db.insert(chatMessages).values({ officeId: ctx.officeId, tenantId, fromTenant: false, author: ctx.name, body: cleanText(body) });
}

export async function markChatRead(db: Db, ctx: OfficeCtx, tenantId: string) {
  await ownTenant(db, ctx, tenantId);
  await db
    .update(chatMessages)
    .set({ readAt: new Date() })
    .where(and(eq(chatMessages.officeId, ctx.officeId), eq(chatMessages.tenantId, tenantId), eq(chatMessages.fromTenant, true), isNull(chatMessages.readAt)));
}

// ---- Costs and approvals ----

export function listCosts(db: Db, ctx: OfficeCtx) {
  return db
    .select({
      id: costs.id, category: costs.category, description: costs.description, vendor: costs.vendor, amount: costs.amount, costDate: costs.costDate, status: costs.status,
      createdBy: costs.createdBy, decidedBy: costs.decidedBy, decidedAt: costs.decidedAt, requestId: costs.requestId, approvalEnc: costs.approvalEnc,
      buildingId: buildings.id, buildingNumber: buildings.buildingNumber, district: buildings.district, ownerName: owners.name, ownerMobile: owners.mobile,
      receiptId: sql<string | null>`(select f.id from ${files} f where f.cost_id = ${costs.id} order by f.created_at limit 1)`,
    })
    .from(costs)
    .leftJoin(buildings, eq(buildings.id, costs.buildingId))
    .leftJoin(owners, eq(owners.id, buildings.ownerId))
    .where(and(eq(costs.officeId, ctx.officeId), inScope(ctx, costs.buildingId)))
    .orderBy(desc(costs.costDate), desc(costs.createdAt));
}
export type CostRow = Awaited<ReturnType<typeof listCosts>>[number];

export type CostInput = { category: string; description: string; vendor: string; amount: string; costDate: string; buildingId: string; requestId?: string; needsApproval: boolean };

// Staff costs above the office's limit wait for approval; anyone can ask for approval on theirs.
export async function addCost(db: Db, ctx: OfficeCtx, v: CostInput) {
  const amount = Number(v.amount);
  if (!(amount > 0 && amount < 1e9)) throw new OpError("flag.numberFormat");
  if (!isDate(v.costDate)) throw new OpError("flag.dateFormat");
  let buildingId = v.buildingId || null;
  if (v.requestId) {
    const [r] = await listRequests(db, ctx, { id: v.requestId });
    if (!r) throw new OpError("op.notFound");
    buildingId = r.buildingId;
  }
  if (buildingId) await ownBuilding(db, ctx, buildingId);
  else if (ctx.scope) throw new OpError("op.pickBuilding");
  const [office] = await db.select({ limit: offices.approvalLimit }).from(offices).where(eq(offices.id, ctx.officeId)).limit(1);
  const overLimit = ctx.role !== "admin" && office?.limit != null && amount > Number(office.limit);
  const [row] = await db
    .insert(costs)
    .values({
      officeId: ctx.officeId, buildingId, requestId: v.requestId || null, category: oneOf(COST_CATEGORIES, v.category), description: cleanText(v.description, 300),
      vendor: v.vendor.trim().slice(0, 200) || null, amount: amount.toFixed(2), costDate: v.costDate, createdBy: ctx.name, status: v.needsApproval || overLimit ? "pending" : "logged",
    })
    .returning({ id: costs.id });
  return row.id;
}

export async function decideCost(db: Db, ctx: OfficeCtx, id: string, approve: boolean) {
  requireAdmin(ctx);
  await db
    .update(costs)
    .set({ status: approve ? "approved" : "rejected", decidedBy: ctx.name, decidedAt: new Date() })
    .where(and(eq(costs.id, id), eq(costs.officeId, ctx.officeId), eq(costs.status, "pending")));
}

export async function deleteCost(db: Db, ctx: OfficeCtx, id: string) {
  requireAdmin(ctx);
  await db.delete(costs).where(and(eq(costs.id, id), eq(costs.officeId, ctx.officeId)));
}

export async function makeApprovalLink(db: Db, ctx: OfficeCtx, id: string) {
  requireAdmin(ctx);
  const t = newToken();
  await db.update(costs).set({ approvalHash: t.hash, approvalEnc: t.enc }).where(and(eq(costs.id, id), eq(costs.officeId, ctx.officeId), eq(costs.status, "pending")));
}
export const approvalToken = (enc: string | null) => (enc ? decryptText(enc) : null);

// What an owner sees from an approval link. Only that one cost.
export async function costByToken(db: Db, token: string) {
  const [row] = await db
    .select({
      id: costs.id, description: costs.description, vendor: costs.vendor, amount: costs.amount, costDate: costs.costDate, category: costs.category, status: costs.status, decidedAt: costs.decidedAt,
      officeName: offices.name, buildingNumber: buildings.buildingNumber, district: buildings.district, ownerName: owners.name,
    })
    .from(costs)
    .innerJoin(offices, eq(offices.id, costs.officeId))
    .leftJoin(buildings, eq(buildings.id, costs.buildingId))
    .leftJoin(owners, eq(owners.id, buildings.ownerId))
    .where(eq(costs.approvalHash, hashToken(token)))
    .limit(1);
  return row ?? null;
}

export async function decideByToken(db: Db, token: string, approve: boolean) {
  const cost = await costByToken(db, token);
  if (!cost) throw new OpError("op.notFound");
  await db
    .update(costs)
    .set({ status: approve ? "approved" : "rejected", decidedBy: cost.ownerName ?? "—", decidedAt: new Date() })
    .where(and(eq(costs.id, cost.id), eq(costs.status, "pending")));
}

// ---- Numbers for the sidebar and overview ----

export async function badges(db: Db, ctx: OfficeCtx) {
  const day = riyadhDay();
  const [[req], chats, [pend], taskRows] = await Promise.all([
    db
      .select({ n: count() })
      .from(maintenanceRequests)
      .innerJoin(units, eq(units.id, maintenanceRequests.unitId))
      .where(and(eq(maintenanceRequests.officeId, ctx.officeId), inScope(ctx, units.buildingId), eq(maintenanceRequests.status, "new"))),
    listChats(db, ctx),
    ctx.role === "admin" ? db.select({ n: count() }).from(costs).where(and(eq(costs.officeId, ctx.officeId), eq(costs.status, "pending"))) : Promise.resolve([{ n: 0 }]),
    listTasks(db, ctx),
  ]);
  return {
    requests: req.n,
    messages: chats.reduce((n, c) => n + c.unread, 0),
    approvals: pend.n,
    tasks: taskRows.filter((t) => !t.doneAt && t.dueDate <= day && (ctx.role === "admin" || t.assigneeId === ctx.memberId)).length,
  };
}
