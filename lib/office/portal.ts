import { and, asc, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getDb, type Db } from "@/db";
import { announcements, chatMessages, contracts, files, maintenanceRequests, offices, renewalOffers, requestEvents, tenantAccess, tenants, units } from "@/db/schema";
import { normalizeMobile } from "@/lib/contracts/checks";
import { hashToken, sign, unsign } from "@/lib/crypto";
import { OpError, riyadhDay, type OfficeCtx } from "./context";
import { attached, readUpload, roomFor, storeFile } from "./files";
import { listContracts, listInstallments, MAX_ATTEMPTS, readToken, startMoveOut } from "./properties";
import { addRequest, cleanText, listRequests } from "./work";

// The tenant's private page: /t/<token>. Two ways in, both only after the office turned access on:
// the office's link plus the last 4 digits of their ID, or /login/tenant with their mobile number and
// those digits. Either sets a signed cookie for 90 days. Every read and write below starts from that
// tenant. (The login has no SMS code yet: docs/IMPORT_AND_ACCESS.md adds one once a sender is registered.)

const COOKIE = "aqdi-tenant";
const NINETY_DAYS = 60 * 60 * 24 * 90;

export type PortalTenant = { accessId: string; tenantId: string; officeId: string; name: string; idType: string; idLast4: string; failedAttempts: number; officeName: string; officePhone: string | null };

export async function findAccess(db: Db, token: string): Promise<PortalTenant | null> {
  const [row] = await db
    .select({
      accessId: tenantAccess.id, tenantId: tenants.id, officeId: tenantAccess.officeId, name: tenants.name, idType: tenants.idType, idLast4: tenants.idLast4,
      failedAttempts: tenantAccess.failedAttempts, officeName: offices.name, officePhone: offices.phone,
    })
    .from(tenantAccess)
    .innerJoin(tenants, eq(tenants.id, tenantAccess.tenantId))
    .innerJoin(offices, eq(offices.id, tenantAccess.officeId))
    .where(eq(tenantAccess.tokenHash, hashToken(token)))
    .limit(1);
  return row ?? null;
}

// Counts the try before checking it, in one statement, so parallel guesses can't slip past the limit.
export async function checkDigits(db: Db, token: string, digits: string): Promise<"ok" | "wrong" | "locked"> {
  const access = await findAccess(db, token);
  if (!access) return "wrong";
  const counted = await db
    .update(tenantAccess)
    .set({ failedAttempts: sql`${tenantAccess.failedAttempts} + 1` })
    .where(and(eq(tenantAccess.id, access.accessId), lt(tenantAccess.failedAttempts, MAX_ATTEMPTS)))
    .returning({ n: tenantAccess.failedAttempts });
  if (!counted.length) return "locked";
  if (digits.length !== 4 || digits !== access.idLast4) return counted[0].n >= MAX_ATTEMPTS ? "locked" : "wrong";
  await db.update(tenantAccess).set({ failedAttempts: 0, lastOpenedAt: new Date() }).where(eq(tenantAccess.id, access.accessId));
  return "ok";
}

const western = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");

export async function openPortal(token: string, rawDigits: string) {
  const db = getDb();
  const result = await checkDigits(db, token, western(rawDigits));
  if (result !== "ok") throw new OpError(result === "locked" ? "portal.locked" : "portal.wrongDigits");
  const access = (await findAccess(db, token))!;
  await remember([access.accessId, ...(await openIds())]);
}

// The pages this browser may open. Usually one; more when someone rents through two offices.
async function openIds() {
  await connection(); // the expiry check below needs the real time, never a prefetched one
  const [ids, exp] = (unsign((await cookies()).get(COOKIE)?.value) ?? "").split(":");
  return ids && Number(exp) > Date.now() / 1000 ? ids.split(",") : [];
}
async function remember(ids: string[]) {
  (await cookies()).set(COOKIE, sign(`${[...new Set(ids)].slice(0, 5).join(",")}:${Math.floor(Date.now() / 1000) + NINETY_DAYS}`), {
    httpOnly: true, secure: process.env.NODE_ENV === "production" && !process.env.AQDI_LOCAL_DB, sameSite: "lax", path: "/t", maxAge: NINETY_DAYS,
  });
}
export async function closePortal() {
  (await cookies()).delete({ name: COOKIE, path: "/t" });
}

// The tenant pages a mobile number and ID digits open. Tries are counted per page before checking,
// with the same limit as the link, and only pages the office turned on can be found.
export async function findByMobile(db: Db, rawMobile: string, rawDigits: string) {
  const mobile = normalizeMobile(rawMobile);
  const digits = western(rawDigits);
  if (!mobile || digits.length !== 4) return [];
  const rows = await db
    .select({ id: tenantAccess.id, tokenEnc: tenantAccess.tokenEnc, idLast4: tenants.idLast4, officeName: offices.name })
    .from(tenantAccess)
    .innerJoin(tenants, eq(tenants.id, tenantAccess.tenantId))
    .innerJoin(offices, eq(offices.id, tenantAccess.officeId))
    .where(eq(tenants.mobile, mobile));
  if (!rows.length) return [];
  const counted = await db
    .update(tenantAccess)
    .set({ failedAttempts: sql`${tenantAccess.failedAttempts} + 1` })
    .where(and(inArray(tenantAccess.id, rows.map((r) => r.id)), lt(tenantAccess.failedAttempts, MAX_ATTEMPTS)))
    .returning({ id: tenantAccess.id });
  const open = rows.filter((r) => counted.some((c) => c.id === r.id));
  const mine = open.filter((r) => r.idLast4 === digits);
  if (!mine.length) return [];
  await db.update(tenantAccess).set({ failedAttempts: 0, lastOpenedAt: new Date() }).where(inArray(tenantAccess.id, mine.map((r) => r.id)));
  // A family member sharing the number with another ID: this wasn't a wrong try on their page.
  const others = open.filter((r) => r.idLast4 !== digits).map((r) => r.id);
  if (others.length) await db.update(tenantAccess).set({ failedAttempts: sql`greatest(${tenantAccess.failedAttempts} - 1, 0)` }).where(inArray(tenantAccess.id, others));
  return Promise.all(mine.map(async (r) => ({ accessId: r.id, officeName: r.officeName, token: await readToken(db, r) })));
}

export async function logInTenant(mobile: string, digits: string) {
  const pages = await findByMobile(getDb(), mobile, digits);
  if (pages.length) await remember(pages.map((p) => p.accessId));
  return pages.map(({ token, officeName }) => ({ token, officeName }));
}

// The tenant behind a link, only when this browser has already passed the digits check for it.
export async function portalTenant(token: string) {
  const ids = await openIds();
  const access = await findAccess(getDb(), token);
  if (!access) return { access: null, open: false } as const;
  return { access, open: ids.includes(access.accessId) } as const;
}

export async function requirePortal(token: string) {
  const { access, open } = await portalTenant(token);
  if (!access || !open) throw new OpError("portal.expired");
  return access;
}

// The office functions need a member; the tenant acts under their own name, never as staff.
const asCtx = (t: PortalTenant): OfficeCtx => ({ officeId: t.officeId, memberId: "", name: t.name, role: "staff", scope: null });

export async function portalData(db: Db, t: PortalTenant) {
  const ctx = asCtx(t);
  const day = riyadhDay();
  const leases = await listContracts(db, ctx, { tenantId: t.tenantId });
  const current = leases.find((c) => c.startDate <= day && c.endDate >= day) ?? leases.find((c) => c.startDate > day) ?? leases.at(-1) ?? null;
  const live = leases.filter((c) => c.endDate >= day);
  const buildingIds = [...new Set(live.map((c) => c.buildingId))];
  const [installments, requests, notices, chat, docs, offers] = await Promise.all([
    current ? listInstallments(db, ctx, current.id) : [],
    listRequests(db, ctx, { tenantId: t.tenantId }),
    // Notices are for people living there now: a former tenant stops seeing them.
    live.length
      ? db
          .select({ id: announcements.id, title: announcements.title, body: announcements.body, createdAt: announcements.createdAt })
          .from(announcements)
          .where(and(eq(announcements.officeId, t.officeId), or(isNull(announcements.buildingId), inArray(announcements.buildingId, buildingIds))))
          .orderBy(desc(announcements.createdAt))
          .limit(10)
      : [],
    db.select().from(chatMessages).where(and(eq(chatMessages.officeId, t.officeId), eq(chatMessages.tenantId, t.tenantId))).orderBy(asc(chatMessages.createdAt)),
    db
      .select({ id: files.id, name: files.name, kind: files.kind })
      .from(files)
      .where(and(eq(files.officeId, t.officeId), eq(files.tenantId, t.tenantId), eq(files.sharedWithTenant, true)))
      .orderBy(desc(files.createdAt)),
    db
      .select({ offer: renewalOffers, unitNumber: units.unitNumber })
      .from(renewalOffers)
      .innerJoin(contracts, eq(contracts.id, renewalOffers.contractId))
      .innerJoin(units, eq(units.id, contracts.unitId))
      .where(and(eq(contracts.tenantId, t.tenantId), eq(renewalOffers.officeId, t.officeId)))
      .orderBy(desc(renewalOffers.createdAt))
      .limit(1),
  ]);
  return { current, live, installments: installments.filter((i) => i.dueDate >= day), requests, notices, chat, docs, offer: offers[0]?.offer ?? null };
}

export async function portalRequest(db: Db, t: PortalTenant, v: { unitId: string; category: string; description: string; preferredTime: string }, photo: FormDataEntryValue | null) {
  const { live } = await portalData(db, t);
  // Only for a unit this tenant is renting now.
  const lease = live.find((c) => c.unitId === v.unitId);
  if (!lease) throw new OpError("portal.noLease");
  const today = (await listRequests(db, asCtx(t), { tenantId: t.tenantId })).filter((r) => Date.now() - r.createdAt.getTime() < 86_400_000);
  if (today.length >= 10) throw new OpError("portal.tooMany");
  const upload = attached(photo) ? await readUpload(photo) : null;
  if (upload && !upload.mime.startsWith("image/")) throw new OpError("op.photoOnly");
  if (upload) await roomFor(db, t.officeId, upload);
  const id = await addRequest(db, asCtx(t), { ...v, tenantId: t.tenantId });
  if (upload) await storeFile(db, t.officeId, t.name, "photo", upload, { requestId: id });
}

export async function portalMessage(db: Db, t: PortalTenant, body: string) {
  const [recent] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(chatMessages)
    .where(and(eq(chatMessages.tenantId, t.tenantId), eq(chatMessages.fromTenant, true), sql`${chatMessages.createdAt} > now() - interval '1 hour'`));
  if (recent.n >= 30) throw new OpError("portal.tooMany");
  await db.insert(chatMessages).values({ officeId: t.officeId, tenantId: t.tenantId, fromTenant: true, author: t.name, body: cleanText(body) });
}

export async function portalUnread(db: Db, t: PortalTenant) {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(chatMessages).where(fromOffice(t));
  return row.n;
}
export async function portalMarkRead(db: Db, t: PortalTenant) {
  await db.update(chatMessages).set({ readAt: new Date() }).where(fromOffice(t));
}
const fromOffice = (t: PortalTenant) => and(eq(chatMessages.officeId, t.officeId), eq(chatMessages.tenantId, t.tenantId), eq(chatMessages.fromTenant, false), isNull(chatMessages.readAt));

export async function portalRate(db: Db, t: PortalTenant, requestId: string, rating: number, note: string) {
  if (![1, 2, 3, 4, 5].includes(rating)) throw new OpError("error.required");
  const rows = await db
    .update(maintenanceRequests)
    .set({ rating, ratingNote: note.trim().slice(0, 500) || null })
    .where(and(eq(maintenanceRequests.id, requestId), eq(maintenanceRequests.tenantId, t.tenantId), eq(maintenanceRequests.status, "done"), isNull(maintenanceRequests.rating)))
    .returning({ id: maintenanceRequests.id });
  if (!rows.length) throw new OpError("op.notFound");
}

export async function portalAnswerOffer(db: Db, t: PortalTenant, offerId: string, accept: boolean) {
  const [row] = await db
    .select({ offer: renewalOffers, endDate: contracts.endDate })
    .from(renewalOffers)
    .innerJoin(contracts, eq(contracts.id, renewalOffers.contractId))
    .where(and(eq(renewalOffers.id, offerId), eq(contracts.tenantId, t.tenantId), eq(renewalOffers.status, "sent")))
    .limit(1);
  if (!row) throw new OpError("op.notFound");
  if (accept) await db.update(renewalOffers).set({ status: "accepted", respondedAt: new Date() }).where(and(eq(renewalOffers.id, offerId), eq(renewalOffers.status, "sent")));
  // Not renewing means leaving on the contract's last day; the office gets the handover checklist.
  else await startMoveOut(db, asCtx(t), row.offer.contractId, row.endDate, true);
}

// A file on the tenant's page: shared with them, or a photo on one of their own requests.
export async function portalFileAllowed(db: Db, t: PortalTenant, fileId: string) {
  const [f] = await db
    .select({ id: files.id })
    .from(files)
    .leftJoin(maintenanceRequests, eq(maintenanceRequests.id, files.requestId))
    .where(
      and(
        eq(files.id, fileId),
        eq(files.officeId, t.officeId),
        or(and(eq(files.tenantId, t.tenantId), eq(files.sharedWithTenant, true)), and(eq(files.kind, "photo"), eq(maintenanceRequests.tenantId, t.tenantId))),
      ),
    )
    .limit(1);
  return !!f;
}

export async function portalPhotos(db: Db, t: PortalTenant) {
  return db
    .select({ id: files.id, requestId: files.requestId })
    .from(files)
    .innerJoin(maintenanceRequests, eq(maintenanceRequests.id, files.requestId))
    .where(and(eq(files.officeId, t.officeId), eq(files.kind, "photo"), eq(maintenanceRequests.tenantId, t.tenantId)))
    .orderBy(asc(files.createdAt));
}

// Status steps for the tenant's requests. Staff notes stay inside the office.
export async function portalSteps(db: Db, t: PortalTenant) {
  return db
    .select({ requestId: requestEvents.requestId, status: requestEvents.status, createdAt: requestEvents.createdAt })
    .from(requestEvents)
    .innerJoin(maintenanceRequests, eq(maintenanceRequests.id, requestEvents.requestId))
    .where(and(eq(maintenanceRequests.tenantId, t.tenantId), eq(maintenanceRequests.officeId, t.officeId)))
    .orderBy(asc(requestEvents.createdAt));
}
