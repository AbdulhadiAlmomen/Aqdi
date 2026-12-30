import { and, asc, count, desc, eq, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { buildings, contracts, installments, maintenanceRequests, moveOuts, offices, owners, renewalOffers, tenantAccess, tenants, units } from "@/db/schema";
import { normalizeMobile } from "@/lib/contracts/checks";
import { decryptText, newToken } from "@/lib/crypto";
import { inScope, OpError, ownBuilding, ownContract, ownTenant, ownUnit, requireAdmin, riyadhDay, tenantInScope, type OfficeCtx } from "./context";

export type LeaseState = "upcoming" | "active" | "ending" | "ended";

export function leaseState(start: string, end: string, today: string, soon: string): LeaseState {
  if (end < today) return "ended";
  if (start > today) return "upcoming";
  return end <= soon ? "ending" : "active";
}

export type BuildingInput = { city: string; district: string; street: string; buildingNumber: string; postalCode: string; deedNumber: string; ownerId: string };
export type UnitInput = { unitNumber: string; unitType: string; floor: string; areaSqm: string };

const orNull = (s: string) => s.trim() || null;

async function buildingValues(db: Db, ctx: OfficeCtx, v: BuildingInput) {
  if (!v.district.trim() || !v.buildingNumber.trim()) throw new OpError("error.required");
  if (v.ownerId) {
    const [o] = await db.select({ id: owners.id }).from(owners).where(and(eq(owners.id, v.ownerId), eq(owners.officeId, ctx.officeId))).limit(1);
    if (!o) throw new OpError("op.notFound");
  }
  return {
    city: orNull(v.city), district: v.district.trim(), street: orNull(v.street), buildingNumber: v.buildingNumber.trim(),
    postalCode: orNull(v.postalCode), deedNumber: orNull(v.deedNumber), ownerId: orNull(v.ownerId),
  };
}

export async function addBuilding(db: Db, ctx: OfficeCtx, v: BuildingInput) {
  // A new building would be outside a limited staff member's buildings.
  if (ctx.scope) throw new OpError("op.adminOnly");
  await db.insert(buildings).values({ officeId: ctx.officeId, ...(await buildingValues(db, ctx, { ...v, ownerId: ctx.role === "admin" ? v.ownerId : "" })) });
}

export async function editBuilding(db: Db, ctx: OfficeCtx, id: string, v: BuildingInput) {
  const before = await ownBuilding(db, ctx, id);
  // Who owns the building is the admin's to change.
  const ownerId = ctx.role === "admin" ? v.ownerId : (before.ownerId ?? "");
  await db.update(buildings).set(await buildingValues(db, ctx, { ...v, ownerId })).where(eq(buildings.id, id));
}

// Only an empty building can go: deleting one with contracts would take the leases with it.
export async function deleteBuilding(db: Db, ctx: OfficeCtx, id: string) {
  requireAdmin(ctx);
  await ownBuilding(db, ctx, id);
  const [{ n }] = await db.select({ n: count() }).from(units).where(eq(units.buildingId, id));
  if (n) throw new OpError("op.buildingHasUnits");
  await db.delete(buildings).where(eq(buildings.id, id));
}

function unitValues(v: UnitInput) {
  if (!v.unitNumber.trim()) throw new OpError("error.required");
  const area = v.areaSqm.trim();
  if (area && !(Number(area) > 0 && Number(area) < 1e6)) throw new OpError("flag.numberFormat");
  return { unitNumber: v.unitNumber.trim(), unitType: orNull(v.unitType), floor: orNull(v.floor), areaSqm: area || null };
}

async function unitNumberFree(db: Db, buildingId: string, unitNumber: string, except?: string) {
  const [dup] = await db
    .select({ id: units.id })
    .from(units)
    .where(and(eq(units.buildingId, buildingId), eq(units.unitNumber, unitNumber), except ? ne(units.id, except) : undefined))
    .limit(1);
  if (dup) throw new OpError("op.unitExists");
}

export async function addUnit(db: Db, ctx: OfficeCtx, buildingId: string, v: UnitInput) {
  await ownBuilding(db, ctx, buildingId);
  const values = unitValues(v);
  await unitNumberFree(db, buildingId, values.unitNumber);
  await db.insert(units).values({ officeId: ctx.officeId, buildingId, ...values });
}

export async function editUnit(db: Db, ctx: OfficeCtx, id: string, v: UnitInput) {
  const unit = await ownUnit(db, ctx, id);
  const values = unitValues(v);
  await unitNumberFree(db, unit.buildingId, values.unitNumber, id);
  await db.update(units).set(values).where(eq(units.id, id));
}

export async function deleteUnit(db: Db, ctx: OfficeCtx, id: string) {
  requireAdmin(ctx);
  await ownUnit(db, ctx, id);
  const [{ c }] = await db.select({ c: count() }).from(contracts).where(eq(contracts.unitId, id));
  const [{ r }] = await db.select({ r: count() }).from(maintenanceRequests).where(eq(maintenanceRequests.unitId, id));
  if (c || r) throw new OpError("op.unitInUse");
  await db.delete(units).where(eq(units.id, id));
}

export function listBuildings(db: Db, ctx: OfficeCtx) {
  return db
    .select({
      id: buildings.id, city: buildings.city, district: buildings.district, street: buildings.street, buildingNumber: buildings.buildingNumber,
      postalCode: buildings.postalCode, deedNumber: buildings.deedNumber, ownerId: buildings.ownerId, ownerName: owners.name,
    })
    .from(buildings)
    .leftJoin(owners, eq(owners.id, buildings.ownerId))
    .where(and(eq(buildings.officeId, ctx.officeId), inScope(ctx, buildings.id)))
    .orderBy(asc(buildings.createdAt));
}

export function listUnits(db: Db, ctx: OfficeCtx) {
  return db
    .select({ id: units.id, buildingId: units.buildingId, unitNumber: units.unitNumber, unitType: units.unitType, floor: units.floor, areaSqm: units.areaSqm })
    .from(units)
    .where(and(eq(units.officeId, ctx.officeId), inScope(ctx, units.buildingId)))
    .orderBy(asc(units.unitNumber));
}

// Contracts with their unit, building, tenant and latest renewal answer.
export async function listContracts(db: Db, ctx: OfficeCtx, only: { tenantId?: string; contractId?: string } = {}) {
  const rows = await db
    .select({
      id: contracts.id, contractNumber: contracts.contractNumber, startDate: contracts.startDate, endDate: contracts.endDate,
      annualRent: contracts.annualRent, paymentCycle: contracts.paymentCycle,
      unitId: units.id, unitNumber: units.unitNumber, unitType: units.unitType,
      buildingId: buildings.id, district: buildings.district, buildingNumber: buildings.buildingNumber, city: buildings.city, street: buildings.street,
      tenantId: tenants.id, tenantName: tenants.name, tenantMobile: tenants.mobile, tenantIdType: tenants.idType, tenantIdLast4: tenants.idLast4,
    })
    .from(contracts)
    .innerJoin(units, eq(units.id, contracts.unitId))
    .innerJoin(buildings, eq(buildings.id, units.buildingId))
    .innerJoin(tenants, eq(tenants.id, contracts.tenantId))
    .where(
      and(
        eq(contracts.officeId, ctx.officeId),
        inScope(ctx, buildings.id),
        only.tenantId ? eq(contracts.tenantId, only.tenantId) : undefined,
        only.contractId ? eq(contracts.id, only.contractId) : undefined,
      ),
    )
    .orderBy(asc(contracts.endDate));
  // A lease is replaced when the same unit has a later one: it's history, not something to renew.
  return rows.map((r) => ({ ...r, replaced: rows.some((o) => o.unitId === r.unitId && o.startDate > r.startDate) }));
}
export type ContractRow = Awaited<ReturnType<typeof listContracts>>[number];

export function listInstallments(db: Db, ctx: OfficeCtx, contractId?: string) {
  return db
    .select({
      id: installments.id, sequence: installments.sequence, dueDate: installments.dueDate, amount: installments.amount, contractId: contracts.id,
      tenantName: tenants.name, unitNumber: units.unitNumber, unitType: units.unitType, district: buildings.district, buildingNumber: buildings.buildingNumber, buildingId: buildings.id,
    })
    .from(installments)
    .innerJoin(contracts, eq(contracts.id, installments.contractId))
    .innerJoin(tenants, eq(tenants.id, contracts.tenantId))
    .innerJoin(units, eq(units.id, contracts.unitId))
    .innerJoin(buildings, eq(buildings.id, units.buildingId))
    .where(and(eq(installments.officeId, ctx.officeId), inScope(ctx, buildings.id), contractId ? eq(contracts.id, contractId) : undefined))
    .orderBy(asc(installments.dueDate), asc(installments.sequence));
}

// ---- Tenants ----

export function listTenants(db: Db, ctx: OfficeCtx) {
  return db
    .select({
      id: tenants.id, name: tenants.name, mobile: tenants.mobile, nationality: tenants.nationality, idType: tenants.idType, idLast4: tenants.idLast4,
      accessId: tenantAccess.id, lastOpenedAt: tenantAccess.lastOpenedAt,
    })
    .from(tenants)
    .leftJoin(tenantAccess, eq(tenantAccess.tenantId, tenants.id))
    .where(and(eq(tenants.officeId, ctx.officeId), tenantInScope(ctx)))
    .orderBy(asc(tenants.name));
}

export async function editTenant(db: Db, ctx: OfficeCtx, id: string, v: { name: string; mobile: string; nationality: string }) {
  await ownTenant(db, ctx, id);
  if (!v.name.trim()) throw new OpError("error.required");
  const mobile = normalizeMobile(v.mobile);
  if (!mobile) throw new OpError("flag.mobileFormat");
  await db.update(tenants).set({ name: v.name.trim(), mobile, nationality: orNull(v.nationality) }).where(eq(tenants.id, id));
}

export const MAX_ATTEMPTS = 5;

// The link's token, or a fresh one when it was stored under another key.
export async function readToken(db: Db, row: { id: string; tokenEnc: string }) {
  try {
    return decryptText(row.tokenEnc);
  } catch {
    const t = newToken();
    await db.update(tenantAccess).set({ tokenHash: t.hash, tokenEnc: t.enc }).where(eq(tenantAccess.id, row.id));
    return t.token;
  }
}

export async function tenantLink(db: Db, ctx: OfficeCtx, tenantId: string) {
  await ownTenant(db, ctx, tenantId);
  const [row] = await db.select().from(tenantAccess).where(eq(tenantAccess.tenantId, tenantId)).limit(1);
  if (!row) return null;
  return { token: await readToken(db, row), lastOpenedAt: row.lastOpenedAt, locked: row.failedAttempts >= MAX_ATTEMPTS };
}

// A new link replaces the old one, which stops working at once (its row, and so its cookie, is gone).
export async function makeTenantLink(db: Db, ctx: OfficeCtx, tenantId: string) {
  await ownTenant(db, ctx, tenantId);
  const t = newToken();
  await db.transaction(async (tx) => {
    await tx.delete(tenantAccess).where(eq(tenantAccess.tenantId, tenantId));
    await tx.insert(tenantAccess).values({ officeId: ctx.officeId, tenantId, tokenHash: t.hash, tokenEnc: t.enc });
  });
}

export async function removeTenantLink(db: Db, ctx: OfficeCtx, tenantId: string) {
  await ownTenant(db, ctx, tenantId);
  await db.delete(tenantAccess).where(eq(tenantAccess.tenantId, tenantId));
}

// Deleting a contract takes its payment schedule, renewal offers and move-out with it (foreign keys
// cascade). The unit and the tenant stay.
export async function deleteContract(db: Db, ctx: OfficeCtx, id: string) {
  requireAdmin(ctx);
  await ownContract(db, ctx, id);
  await db.delete(contracts).where(eq(contracts.id, id));
}

// Deleting a tenant also deletes their contracts, conversation, files and private link. Maintenance
// requests stay with the unit.
export async function deleteTenant(db: Db, ctx: OfficeCtx, id: string) {
  requireAdmin(ctx);
  await ownTenant(db, ctx, id);
  await db.delete(tenants).where(eq(tenants.id, id));
}

// ---- Renewals and move-outs ----

export function listOffers(db: Db, ctx: OfficeCtx) {
  return db
    .select({ offer: renewalOffers })
    .from(renewalOffers)
    .innerJoin(contracts, eq(contracts.id, renewalOffers.contractId))
    .innerJoin(units, eq(units.id, contracts.unitId))
    .where(and(eq(renewalOffers.officeId, ctx.officeId), inScope(ctx, units.buildingId)))
    .orderBy(desc(renewalOffers.createdAt))
    .then((r) => r.map((x) => x.offer));
}

export async function sendOffer(db: Db, ctx: OfficeCtx, contractId: string, v: { newRent: string; newStart: string; newEnd: string; note: string }) {
  const { contract } = await ownContract(db, ctx, contractId);
  const rent = Number(v.newRent);
  if (!(rent > 0 && rent < 1e9)) throw new OpError("flag.numberFormat");
  if (!isDate(v.newStart) || !isDate(v.newEnd)) throw new OpError("flag.dateFormat");
  if (v.newEnd <= v.newStart) throw new OpError("flag.dateOrder");
  if (v.newStart <= contract.endDate) throw new OpError("op.offerOverlap");
  const [leaving] = await db.select({ id: moveOuts.id }).from(moveOuts).where(eq(moveOuts.contractId, contractId)).limit(1);
  if (leaving) throw new OpError("op.alreadyLeaving");
  await db.transaction(async (tx) => {
    // One open offer at a time.
    await tx.update(renewalOffers).set({ status: "withdrawn" }).where(and(eq(renewalOffers.contractId, contractId), eq(renewalOffers.status, "sent")));
    await tx.insert(renewalOffers).values({ officeId: ctx.officeId, contractId, newRent: rent.toFixed(2), newStart: v.newStart, newEnd: v.newEnd, note: orNull(v.note) });
  });
}

// The office records an answer it got by phone, or withdraws the offer.
export async function setOfferStatus(db: Db, ctx: OfficeCtx, offerId: string, status: "accepted" | "declined" | "withdrawn") {
  const [offer] = await db.select().from(renewalOffers).where(and(eq(renewalOffers.id, offerId), eq(renewalOffers.officeId, ctx.officeId))).limit(1);
  if (!offer) throw new OpError("op.notFound");
  await ownContract(db, ctx, offer.contractId);
  await db.update(renewalOffers).set({ status, respondedAt: new Date() }).where(and(eq(renewalOffers.id, offerId), eq(renewalOffers.status, "sent")));
}

export function listMoveOuts(db: Db, ctx: OfficeCtx) {
  return db
    .select({ move: moveOuts })
    .from(moveOuts)
    .innerJoin(contracts, eq(contracts.id, moveOuts.contractId))
    .innerJoin(units, eq(units.id, contracts.unitId))
    .where(and(eq(moveOuts.officeId, ctx.officeId), inScope(ctx, units.buildingId)))
    .orderBy(asc(moveOuts.moveOutDate))
    .then((r) => r.map((x) => x.move));
}

export async function startMoveOut(db: Db, ctx: OfficeCtx, contractId: string, date: string, byTenant = false) {
  await ownContract(db, ctx, contractId);
  if (!isDate(date)) throw new OpError("flag.dateFormat");
  await db.transaction(async (tx) => {
    await tx.update(renewalOffers).set({ status: "declined", respondedAt: new Date() }).where(and(eq(renewalOffers.contractId, contractId), eq(renewalOffers.status, "sent")));
    await tx.insert(moveOuts).values({ officeId: ctx.officeId, contractId, moveOutDate: date, byTenant }).onConflictDoUpdate({ target: moveOuts.contractId, set: { moveOutDate: date } });
  });
}

export async function updateMoveOut(db: Db, ctx: OfficeCtx, id: string, v: { inspected: boolean; keysReturned: boolean; depositSettled: boolean; ejarClosed: boolean }) {
  await db.update(moveOuts).set(v).where(eq(moveOuts.id, await ownMoveOut(db, ctx, id)));
}

export async function cancelMoveOut(db: Db, ctx: OfficeCtx, id: string) {
  await db.delete(moveOuts).where(eq(moveOuts.id, await ownMoveOut(db, ctx, id)));
}

async function ownMoveOut(db: Db, ctx: OfficeCtx, id: string) {
  const [m] = await db.select().from(moveOuts).where(and(eq(moveOuts.id, id), eq(moveOuts.officeId, ctx.officeId))).limit(1);
  if (!m) throw new OpError("op.notFound");
  await ownContract(db, ctx, m.contractId);
  return m.id;
}

export function isDate(iso: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso)) && new Date(iso).toISOString().slice(0, 10) === iso;
}

// ---- Owners ----

export async function listOwners(db: Db, ctx: OfficeCtx) {
  requireAdmin(ctx);
  return db.select().from(owners).where(eq(owners.officeId, ctx.officeId)).orderBy(asc(owners.name));
}

export async function saveOwner(db: Db, ctx: OfficeCtx, id: string | null, v: { name: string; mobile: string; note: string }) {
  requireAdmin(ctx);
  if (!v.name.trim()) throw new OpError("error.required");
  const mobile = v.mobile.trim() ? normalizeMobile(v.mobile) : null;
  if (v.mobile.trim() && !mobile) throw new OpError("flag.mobileFormat");
  const values = { name: v.name.trim(), mobile, note: orNull(v.note) };
  if (id) await db.update(owners).set(values).where(and(eq(owners.id, id), eq(owners.officeId, ctx.officeId)));
  else await db.insert(owners).values({ officeId: ctx.officeId, ...values });
}

export async function deleteOwner(db: Db, ctx: OfficeCtx, id: string) {
  requireAdmin(ctx);
  await db.delete(owners).where(and(eq(owners.id, id), eq(owners.officeId, ctx.officeId)));
}

export async function saveOffice(db: Db, ctx: OfficeCtx, v: { name: string; phone: string; city: string; approvalLimit: string }) {
  requireAdmin(ctx);
  if (!v.name.trim()) throw new OpError("error.required");
  if (v.name.length > 120) throw new OpError("error.tooLong");
  const limit = v.approvalLimit.trim();
  if (limit && !(Number(limit) >= 0 && Number(limit) < 1e9)) throw new OpError("flag.numberFormat");
  await db.update(offices).set({ name: v.name.trim(), phone: orNull(v.phone), city: orNull(v.city), approvalLimit: limit || null }).where(eq(offices.id, ctx.officeId));
}

export const today = () => riyadhDay();
