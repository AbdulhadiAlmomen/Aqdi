import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Db } from "@/db";
import { buildings, contracts, memberships, tenants, units } from "@/db/schema";
import type { MessageKey } from "@/lib/i18n";

// Who is asking: their office, and the buildings they're limited to (null: all of them).
export type OfficeCtx = { officeId: string; memberId: string; name: string; role: "admin" | "staff"; scope: string[] | null };

// A refusal the person should read, as a message key.
export class OpError extends Error {
  constructor(public key: MessageKey) {
    super(key);
  }
}

// Saudi Arabia's date (UTC+3, no daylight saving) as YYYY-MM-DD.
export const riyadhDay = (d = new Date()) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
export function addDays(iso: string, days: number) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

// Limits a query to the member's buildings; nothing to add when they see all of them.
export const inScope = (ctx: OfficeCtx, column: AnyPgColumn): SQL | undefined => (ctx.scope ? inArray(column, ctx.scope) : undefined);

// A tenant belongs to a building through a contract. Limited staff see only those tenants.
export function tenantInScope(ctx: OfficeCtx): SQL | undefined {
  if (!ctx.scope) return undefined;
  return sql`exists (select 1 from ${contracts} c join ${units} u on u.id = c.unit_id where c.tenant_id = ${tenants.id} and ${inArray(sql`u.building_id`, ctx.scope)})`;
}

export function requireAdmin(ctx: OfficeCtx) {
  if (ctx.role !== "admin") throw new OpError("op.adminOnly");
}

// Ids arrive from forms, so each one is looked up inside the office (and scope) before use.
export async function ownBuilding(db: Db, ctx: OfficeCtx, id: string) {
  const [row] = await db.select().from(buildings).where(and(eq(buildings.id, id), eq(buildings.officeId, ctx.officeId), inScope(ctx, buildings.id))).limit(1);
  if (!row) throw new OpError("op.notFound");
  return row;
}

export async function ownUnit(db: Db, ctx: OfficeCtx, id: string) {
  const [row] = await db.select().from(units).where(and(eq(units.id, id), eq(units.officeId, ctx.officeId), inScope(ctx, units.buildingId))).limit(1);
  if (!row) throw new OpError("op.notFound");
  return row;
}

export async function ownTenant(db: Db, ctx: OfficeCtx, id: string) {
  const [row] = await db.select().from(tenants).where(and(eq(tenants.id, id), eq(tenants.officeId, ctx.officeId), tenantInScope(ctx))).limit(1);
  if (!row) throw new OpError("op.notFound");
  return row;
}

export async function ownContract(db: Db, ctx: OfficeCtx, id: string) {
  const [row] = await db
    .select({ contract: contracts, buildingId: units.buildingId })
    .from(contracts)
    .innerJoin(units, eq(units.id, contracts.unitId))
    .where(and(eq(contracts.id, id), eq(contracts.officeId, ctx.officeId), inScope(ctx, units.buildingId)))
    .limit(1);
  if (!row) throw new OpError("op.notFound");
  return row;
}

export async function ownMember(db: Db, ctx: OfficeCtx, id: string) {
  const [row] = await db.select().from(memberships).where(and(eq(memberships.id, id), eq(memberships.officeId, ctx.officeId))).limit(1);
  if (!row) throw new OpError("op.notFound");
  return row;
}
