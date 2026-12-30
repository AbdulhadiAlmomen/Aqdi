import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildings, contracts, costs, installments, memberships, tenantAccess, tenants, units, users } from "@/db/schema";
import { decrypt, encrypt, sign, unsign } from "@/lib/crypto";
import { seedDemo } from "@/lib/demo";
import { addDays, riyadhDay, type OfficeCtx } from "@/lib/office/context";
import * as files from "@/lib/office/files";
import * as portal from "@/lib/office/portal";
import * as props from "@/lib/office/properties";
import { expectedRent, officeReport } from "@/lib/office/reports";
import * as team from "@/lib/office/team";
import * as work from "@/lib/office/work";
import { createOfficeWithAdmin, findMembership } from "@/lib/offices";
import { createTestDb } from "./test-db";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }) }));

const PDF = { bytes: new TextEncoder().encode("%PDF-1.7 secret"), mime: "application/pdf", name: "a.pdf" };

describe("running an office", () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let a: OfficeCtx, b: OfficeCtx, staff: OfficeCtx;
  const ids: Record<string, { building: string; unit: string; tenant: string; contract: string }> = {};
  const day = riyadhDay();

  async function lease(ctx: OfficeCtx, key: string) {
    const [bl] = await t.db.insert(buildings).values({ officeId: ctx.officeId, district: key, buildingNumber: "1" }).returning();
    const [u] = await t.db.insert(units).values({ officeId: ctx.officeId, buildingId: bl.id, unitNumber: "1" }).returning();
    const [tn] = await t.db.insert(tenants).values({ officeId: ctx.officeId, name: `Tenant ${key}`, idType: "iqama", idLast4: "1234", mobile: "0550000000" }).returning();
    const [c] = await t.db.insert(contracts).values({ officeId: ctx.officeId, unitId: u.id, tenantId: tn.id, contractNumber: key, startDate: addDays(day, -300), endDate: addDays(day, 60), annualRent: "12000", paymentCycle: "annual" }).returning();
    await t.db.insert(installments).values({ officeId: ctx.officeId, contractId: c.id, sequence: 1, dueDate: day, amount: "12000" });
    ids[key] = { building: bl.id, unit: u.id, tenant: tn.id, contract: c.id };
  }
  const ctxOf = async (userId: string, name: string): Promise<OfficeCtx> => ({ ...(await findMembership(t.db, userId))!, name });

  beforeAll(async () => {
    t = await createTestDb();
    await t.db.insert(users).values(["a", "b", "s"].map((id) => ({ id, name: id, email: `${id}@example.test` })));
    await createOfficeWithAdmin(t.db, "a", "A");
    await createOfficeWithAdmin(t.db, "b", "B");
    a = await ctxOf("a", "Admin A");
    b = await ctxOf("b", "Admin B");
    await lease(a, "a1");
    await lease(a, "a2");
    await lease(b, "b1");
    const [m] = await t.db.insert(memberships).values({ officeId: a.officeId, userId: "s", role: "staff" }).returning();
    await team.updateMember(t.db, a, m.id, { role: "staff", buildingIds: [ids.a1.building] });
    staff = await ctxOf("s", "Staff");
  });
  afterAll(() => t.close());

  it("another office's ids are refused everywhere", async () => {
    const no = "op.notFound";
    const x = ids.b1;
    await expect(work.addRequest(t.db, a, { unitId: x.unit, category: "ac", description: "x" })).rejects.toThrow(no);
    await expect(work.sendMessage(t.db, a, x.tenant, "x")).rejects.toThrow(no);
    await expect(work.addAnnouncement(t.db, a, { title: "x", body: "x", buildingId: x.building })).rejects.toThrow(no);
    await expect(props.makeTenantLink(t.db, a, x.tenant)).rejects.toThrow(no);
    await expect(props.sendOffer(t.db, a, x.contract, { newRent: "1", newStart: addDays(day, 61), newEnd: addDays(day, 400), note: "" })).rejects.toThrow(no);
    await expect(props.startMoveOut(t.db, a, x.contract, day)).rejects.toThrow(no);
    await expect(props.editBuilding(t.db, a, x.building, { city: "", district: "x", street: "", buildingNumber: "1", postalCode: "", deedNumber: "", ownerId: "" })).rejects.toThrow(no);
    await expect(files.addDocument(t.db, a, { kind: "other", tenantId: x.tenant, buildingId: "", shared: false }, PDF)).rejects.toThrow(no);
    await expect(team.removeMember(t.db, a, b.memberId)).rejects.toThrow(no);
    expect((await props.listContracts(t.db, a)).length).toBe(2);
  });

  it("limited staff see only their buildings", async () => {
    expect(staff.scope).toEqual([ids.a1.building]);
    expect((await props.listBuildings(t.db, staff)).length).toBe(1);
    expect((await props.listTenants(t.db, staff)).map((x) => x.id)).toEqual([ids.a1.tenant]);
    await expect(work.sendMessage(t.db, staff, ids.a2.tenant, "x")).rejects.toThrow("op.notFound");
    await expect(work.addRequest(t.db, staff, { unitId: ids.a2.unit, category: "ac", description: "x" })).rejects.toThrow("op.notFound");
    await expect(props.listOwners(t.db, staff)).rejects.toThrow("op.adminOnly");
    await files.addDocument(t.db, a, { kind: "other", tenantId: "", buildingId: ids.a2.building, shared: false }, PDF);
    await files.addDocument(t.db, a, { kind: "contract", tenantId: ids.a1.tenant, buildingId: "", shared: true }, PDF);
    expect((await files.listFiles(t.db, a)).length).toBe(2);
    expect((await files.listFiles(t.db, staff)).map((f) => f.tenantId)).toEqual([ids.a1.tenant]);
  });

  it("losing the last assigned building doesn't open up the rest", async () => {
    const [m] = await t.db.select().from(memberships).where(eq(memberships.userId, "s"));
    expect(m.limited).toBe(true);
    const { buildingAssignments } = await import("@/db/schema");
    const kept = await t.db.delete(buildingAssignments).where(eq(buildingAssignments.membershipId, m.id)).returning();
    expect((await ctxOf("s", "s")).scope).toEqual([]);
    expect(await props.listBuildings(t.db, await ctxOf("s", "s"))).toEqual([]);
    await t.db.insert(buildingAssignments).values(kept);
  });

  it("a request goes from new to assigned to done, with its history", async () => {
    const id = await work.addRequest(t.db, a, { unitId: ids.a1.unit, category: "ac", description: "Hot" });
    await work.updateRequest(t.db, a, id, { status: "new", assigneeId: staff.memberId, scheduledFor: day, note: "" });
    expect((await work.getRequest(t.db, a, id))?.status).toBe("assigned");
    await work.updateRequest(t.db, staff, id, { status: "done", assigneeId: staff.memberId, scheduledFor: "", note: "Cleaned" });
    const r = (await work.getRequest(t.db, a, id))!;
    expect(r.completedAt).not.toBeNull();
    expect(r.tenantId).toBe(ids.a1.tenant);
    expect(r.events.map((e) => e.status)).toEqual(["new", "assigned", "done"]);
  });

  it("staff costs above the limit wait, and an owner's link decides only once", async () => {
    await props.saveOffice(t.db, a, { name: "A", phone: "", city: "", approvalLimit: "500" });
    const cost = { category: "purchase", description: "Pump", vendor: "", costDate: day, buildingId: ids.a1.building, needsApproval: false };
    await work.addCost(t.db, staff, { ...cost, amount: "500" });
    const id = await work.addCost(t.db, staff, { ...cost, amount: "501" });
    const row = async () => (await work.listCosts(t.db, a)).find((c) => c.id === id)!;
    expect((await row()).status).toBe("pending");
    await expect(work.decideCost(t.db, staff, id, true)).rejects.toThrow("op.adminOnly");
    await work.makeApprovalLink(t.db, a, id);
    const token = work.approvalToken((await row()).approvalEnc)!;
    await work.decideByToken(t.db, token, false);
    await work.decideByToken(t.db, token, true);
    expect((await row()).status).toBe("rejected");
    expect(await work.costByToken(t.db, "guess")).toBeNull();
  });

  it("the tenant link opens with the right digits and locks after 5 wrong tries", async () => {
    await props.makeTenantLink(t.db, a, ids.a1.tenant);
    const first = (await props.tenantLink(t.db, a, ids.a1.tenant))!.token;
    const [stored] = await t.db.select().from(tenantAccess);
    expect(JSON.stringify(stored)).not.toContain(first);
    expect(await portal.checkDigits(t.db, first, "0000")).toBe("wrong");
    expect(await portal.checkDigits(t.db, first, "1234")).toBe("ok");
    for (let i = 0; i < 4; i++) expect(await portal.checkDigits(t.db, first, "0000")).toBe("wrong");
    expect(await portal.checkDigits(t.db, first, "0000")).toBe("locked");
    expect(await portal.checkDigits(t.db, first, "1234")).toBe("locked");
    await props.makeTenantLink(t.db, a, ids.a1.tenant);
    expect(await portal.findAccess(t.db, first)).toBeNull();
  });

  it("a tenant reaches only their own things", async () => {
    const me = (await portal.findAccess(t.db, (await props.tenantLink(t.db, a, ids.a1.tenant))!.token))!;
    await work.addAnnouncement(t.db, a, { title: "Mine", body: "x", buildingId: ids.a1.building });
    await work.addAnnouncement(t.db, a, { title: "Other", body: "x", buildingId: ids.a2.building });
    await work.addAnnouncement(t.db, a, { title: "Everyone", body: "x", buildingId: "" });
    const d = await portal.portalData(t.db, me);
    expect(d.notices.map((n) => n.title).sort()).toEqual(["Everyone", "Mine"]);
    expect(d.docs.length).toBe(1);
    await expect(portal.portalRequest(t.db, me, { unitId: ids.a2.unit, category: "ac", description: "x", preferredTime: "" }, null)).rejects.toThrow("portal.noLease");
    const all = await files.listFiles(t.db, a);
    expect(await portal.portalFileAllowed(t.db, me, all.find((f) => f.shared)!.id)).toBe(true);
    expect(await portal.portalFileAllowed(t.db, me, all.find((f) => !f.shared)!.id)).toBe(false);
    const done = d.requests.find((r) => r.status === "done")!;
    await portal.portalRate(t.db, me, done.id, 5, "");
    await expect(portal.portalRate(t.db, me, done.id, 1, "")).rejects.toThrow("op.notFound");
    await props.sendOffer(t.db, a, ids.a2.contract, { newRent: "13000", newStart: addDays(day, 61), newEnd: addDays(day, 400), note: "" });
    const [other] = await props.listOffers(t.db, a);
    await expect(portal.portalAnswerOffer(t.db, me, other.id, true)).rejects.toThrow("op.notFound");
  });

  it("declining a renewal starts the move-out", async () => {
    const me = (await portal.findAccess(t.db, (await props.tenantLink(t.db, a, ids.a1.tenant))!.token))!;
    await props.sendOffer(t.db, a, ids.a1.contract, { newRent: "13000", newStart: addDays(day, 61), newEnd: addDays(day, 400), note: "" });
    const offer = (await props.listOffers(t.db, a)).find((o) => o.contractId === ids.a1.contract)!;
    await portal.portalAnswerOffer(t.db, me, offer.id, false);
    expect((await props.listMoveOuts(t.db, a)).map((m) => [m.contractId, m.byTenant])).toEqual([[ids.a1.contract, true]]);
    expect((await props.listOffers(t.db, a)).find((o) => o.id === offer.id)?.status).toBe("declined");
  });

  it("an invite works once", async () => {
    const token = await team.createInvite(t.db, a, "staff");
    await t.db.insert(users).values(["n1", "n2"].map((id) => ({ id, name: id, email: `${id}@example.test` })));
    await team.acceptInvite(t.db, token, "n1");
    expect((await findMembership(t.db, "n1"))?.officeId).toBe(a.officeId);
    await expect(team.acceptInvite(t.db, token, "n2")).rejects.toThrow("join.invalid");
    await expect(team.updateMember(t.db, a, a.memberId, { role: "staff", buildingIds: [] })).rejects.toThrow("op.lastAdmin");
  });

  it("files are encrypted at rest and recognised by content, not name", () => {
    const stored = encrypt(PDF.bytes);
    expect(stored.toString("latin1")).not.toContain("secret");
    expect(decrypt(stored).toString()).toBe("%PDF-1.7 secret");
    stored[40] ^= 1;
    expect(() => decrypt(stored)).toThrow();
    expect(files.sniff(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(unsign(sign("abc:1"))).toBe("abc:1");
    expect(unsign(sign("abc:1").replace("abc", "abd"))).toBeNull();
  });

  it("reports count spent money without rejected or waiting costs", async () => {
    await t.db.insert(costs).values({ officeId: a.officeId, category: "other", description: "waiting", amount: "9999", costDate: day, createdBy: "x", status: "pending" });
    const r = await officeReport(t.db, a, 3);
    expect(r.spent).toBe(500);
    expect(r.occupied).toBe(2);
    expect(r.expectedRent).toBe(24000);
    expect((await expectedRent(t.db, a))[0].total).toBe(24000);
  });

  it("the demo office can't invite people", async () => {
    await seedDemo(t.db);
    const [u] = await t.db.select().from(users).where(eq(users.email, "demo@demo.com"));
    const demo = await ctxOf(u.id, "Demo");
    await expect(team.createInvite(t.db, demo, "staff")).rejects.toThrow("op.demoOff");
    expect((await work.listRequests(t.db, demo)).length).toBe(5);
  });

  it("deletes a contract, or a tenant with everything of theirs, for admins of that office only", async () => {
    await expect(props.deleteContract(t.db, a, ids.b1.contract)).rejects.toThrow("op.notFound");
    await expect(props.deleteTenant(t.db, a, ids.b1.tenant)).rejects.toThrow("op.notFound");
    await lease(a, "gone");
    const x = ids.gone;
    await expect(props.deleteContract(t.db, staff, x.contract)).rejects.toThrow("op.adminOnly");
    await expect(props.deleteTenant(t.db, staff, x.tenant)).rejects.toThrow("op.adminOnly");

    await props.deleteContract(t.db, a, x.contract);
    expect(await t.db.select().from(installments).where(eq(installments.contractId, x.contract))).toEqual([]);
    expect((await props.listTenants(t.db, a)).some((r) => r.id === x.tenant)).toBe(true);

    await lease(a, "gone2");
    const y = ids.gone2;
    await props.deleteTenant(t.db, a, y.tenant);
    expect(await props.listContracts(t.db, a, { contractId: y.contract })).toEqual([]);
    expect((await props.listUnits(t.db, a)).some((u) => u.id === y.unit)).toBe(true);
    expect(await props.listContracts(t.db, b, { contractId: ids.b1.contract })).toHaveLength(1);
  });

  it("a tenant logs in with mobile and ID digits, only when the office turned it on", async () => {
    await lease(a, "log1");
    await lease(b, "log2");
    const [x, y] = [ids.log1, ids.log2];
    const set = (id: string, v: { mobile: string; idLast4: string }) => t.db.update(tenants).set(v).where(eq(tenants.id, id));
    await set(x.tenant, { mobile: "0551112222", idLast4: "7777" });
    await set(y.tenant, { mobile: "0551112222", idLast4: "8888" });
    expect(await portal.findByMobile(t.db, "0551112222", "7777")).toEqual([]); // not turned on
    await props.makeTenantLink(t.db, a, x.tenant);
    await props.makeTenantLink(t.db, b, y.tenant);
    const token = (await props.tenantLink(t.db, a, x.tenant))!.token;
    // However the number is written, and only the matching person's page.
    for (const m of ["0551112222", "+966 55 111 2222", "٠٥٥١١١٢٢٢٢"]) expect((await portal.findByMobile(t.db, m, "7777")).map((p) => p.token)).toEqual([token]);
    const tries = async (id: string) => (await t.db.select().from(tenantAccess).where(eq(tenantAccess.tenantId, id)))[0].failedAttempts;
    expect(await tries(y.tenant)).toBe(0); // someone sharing the number isn't locked out by it
    expect(await portal.findByMobile(t.db, "0551112222", "")).toEqual([]);
    for (let i = 0; i < 5; i++) expect(await portal.findByMobile(t.db, "0551112222", "0000")).toEqual([]);
    expect(await portal.findByMobile(t.db, "0551112222", "7777")).toEqual([]); // locked
    expect((await props.tenantLink(t.db, a, x.tenant))!.locked).toBe(true);
    await props.removeTenantLink(t.db, a, x.tenant);
    expect(await portal.findByMobile(t.db, "0551112222", "7777")).toEqual([]); // turned off
  });

  it("office messages count as unread for that tenant until opened", async () => {
    await props.makeTenantLink(t.db, a, ids.a1.tenant);
    const me = (await portal.findAccess(t.db, (await props.tenantLink(t.db, a, ids.a1.tenant))!.token))!;
    await portal.portalMarkRead(t.db, me);
    await work.sendMessage(t.db, a, ids.a1.tenant, "hello");
    await work.sendMessage(t.db, a, ids.a2.tenant, "someone else");
    expect(await portal.portalUnread(t.db, me)).toBe(1);
    await portal.portalMarkRead(t.db, me);
    expect(await portal.portalUnread(t.db, me)).toBe(0);
  });

  it("every demo tenant can log in", async () => {
    await seedDemo(t.db);
    expect(await portal.findByMobile(t.db, "0550000101", "4821")).toHaveLength(1);
    expect(await portal.findByMobile(t.db, "0550000107", "3375")).toHaveLength(1);
  });
});
