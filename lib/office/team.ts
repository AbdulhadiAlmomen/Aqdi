import { and, count, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { buildingAssignments, memberships, MEMBERSHIP_ROLES, offices, teamInvites, users } from "@/db/schema";
import { DEMO_EMAIL } from "@/lib/demo-account";
import { hashToken, newToken } from "@/lib/crypto";
import { OpError, ownBuilding, ownMember, requireAdmin, type OfficeCtx } from "./context";
import { oneOf } from "./work";

const INVITE_DAYS = 7;

// The demo's password is public, so what could be misused there is switched off.
export async function isDemoOffice(db: Db, officeId: string) {
  const [row] = await db
    .select({ id: users.id })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.officeId, officeId), eq(users.email, DEMO_EMAIL)))
    .limit(1);
  return !!row;
}
export async function notInDemo(db: Db, officeId: string) {
  if (await isDemoOffice(db, officeId)) throw new OpError("op.demoOff");
}

export async function createInvite(db: Db, ctx: OfficeCtx, role: string) {
  requireAdmin(ctx);
  await notInDemo(db, ctx.officeId);
  const t = newToken();
  await db.insert(teamInvites).values({ officeId: ctx.officeId, role: oneOf(MEMBERSHIP_ROLES, role), tokenHash: t.hash, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) });
  return t.token;
}

export async function findInvite(db: Db, token: string) {
  const [row] = await db
    .select({ id: teamInvites.id, officeId: teamInvites.officeId, role: teamInvites.role, officeName: offices.name })
    .from(teamInvites)
    .innerJoin(offices, eq(offices.id, teamInvites.officeId))
    .where(and(eq(teamInvites.tokenHash, hashToken(token)), isNull(teamInvites.acceptedAt), gt(teamInvites.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
}

// Claims the invite and adds the member together: two people racing on one link can't both get in.
export async function acceptInvite(db: Db, token: string, userId: string) {
  await db.transaction(async (tx) => {
    const [invite] = await tx
      .update(teamInvites)
      .set({ acceptedAt: new Date() })
      .where(and(eq(teamInvites.tokenHash, hashToken(token)), isNull(teamInvites.acceptedAt), gt(teamInvites.expiresAt, new Date())))
      .returning();
    if (!invite) throw new OpError("join.invalid");
    await tx.insert(memberships).values({ officeId: invite.officeId, userId, role: invite.role });
  });
}

export async function pendingInvites(db: Db, ctx: OfficeCtx) {
  requireAdmin(ctx);
  return db
    .select({ id: teamInvites.id, role: teamInvites.role, expiresAt: teamInvites.expiresAt })
    .from(teamInvites)
    .where(and(eq(teamInvites.officeId, ctx.officeId), isNull(teamInvites.acceptedAt), gt(teamInvites.expiresAt, new Date())));
}

export async function cancelInvite(db: Db, ctx: OfficeCtx, id: string) {
  requireAdmin(ctx);
  await db.delete(teamInvites).where(and(eq(teamInvites.id, id), eq(teamInvites.officeId, ctx.officeId)));
}

export function listAssignments(db: Db, ctx: OfficeCtx) {
  return db.select().from(buildingAssignments).where(eq(buildingAssignments.officeId, ctx.officeId));
}

async function keepAnAdmin(db: Db, ctx: OfficeCtx) {
  const [{ n }] = await db.select({ n: count() }).from(memberships).where(and(eq(memberships.officeId, ctx.officeId), eq(memberships.role, "admin")));
  if (n <= 1) throw new OpError("op.lastAdmin");
}

export async function updateMember(db: Db, ctx: OfficeCtx, id: string, v: { role: string; buildingIds: string[] }) {
  requireAdmin(ctx);
  await notInDemo(db, ctx.officeId);
  const member = await ownMember(db, ctx, id);
  const role = oneOf(MEMBERSHIP_ROLES, v.role);
  if (member.role === "admin" && role !== "admin") await keepAnAdmin(db, ctx);
  for (const b of v.buildingIds) await ownBuilding(db, ctx, b);
  const limited = role === "staff" && v.buildingIds.length > 0;
  await db.transaction(async (tx) => {
    await tx.update(memberships).set({ role, limited }).where(eq(memberships.id, id));
    await tx.delete(buildingAssignments).where(eq(buildingAssignments.membershipId, id));
    if (limited) {
      await tx.insert(buildingAssignments).values(v.buildingIds.map((buildingId) => ({ officeId: ctx.officeId, membershipId: id, buildingId })));
    }
  });
}

// Removes the person's account too: an account belongs to one office, so there's nothing left for it.
export async function removeMember(db: Db, ctx: OfficeCtx, id: string) {
  requireAdmin(ctx);
  await notInDemo(db, ctx.officeId);
  const member = await ownMember(db, ctx, id);
  if (member.id === ctx.memberId) throw new OpError("op.notYourself");
  if (member.role === "admin") await keepAnAdmin(db, ctx);
  await db.delete(users).where(eq(users.id, member.userId));
}
