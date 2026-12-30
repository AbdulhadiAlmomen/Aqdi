// The demo account: demo@demo.com / password123!, an office with made-up buildings, units and
// contracts. seedDemo() is safe to run any number of times (it runs on every production build):
// it makes sure the login works and the office is on the free plan, and adds the sample data only to
// an empty office, so anything imported during a demo stays.
//
// The demo office used to be paid (unlimited AI imports) for grading. With grading done, it is a
// free office like any other: its password is public, and unlimited imports would spend the
// Anthropic budget. It already holds more contracts than the free limit, so AI imports stay off.
//
// Imports use relative paths with extensions so Node can run this file directly (scripts/seed-demo.mts).
import { and, count, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/index.ts";
import {
  accounts, announcements, buildings, chatMessages, contracts, costs, installments, maintenanceRequests, memberships, moveOuts, offices, owners, renewalOffers, requestEvents, tasks, tenantAccess, tenants, units, users,
} from "../db/schema.ts";
import { newToken } from "./crypto.ts";
import { hashPassword, verifyPassword } from "./password.ts";

import { DEMO_EMAIL, DEMO_PASSWORD } from "./demo-account.ts";

export { DEMO_EMAIL, DEMO_PASSWORD };
export const DEMO_OFFICE_NAME = "مكتب تجريبي · Demo Office";
const DEMO_NAME = "Demo Admin";

type Cycle = "monthly" | "quarterly" | "semi_annual" | "annual";
const INSTALLMENTS_PER_YEAR: Record<Cycle, number> = { monthly: 12, quarterly: 4, semi_annual: 2, annual: 1 };

// All names, numbers and addresses are made up.
const BUILDINGS = [
  {
    key: "narjis",
    city: "Riyadh", district: "Al Narjis", street: "Anas Ibn Malik Rd", buildingNumber: "7421",
    postalCode: "13326", additionalNumber: "3184", deedNumber: "990000000101",
    units: [
      { number: "101", type: "Apartment", floor: "1", area: "120" },
      { number: "102", type: "Apartment", floor: "1", area: "135" },
      { number: "201", type: "Apartment", floor: "2", area: "120" },
      { number: "202", type: "Apartment", floor: "2", area: "135" },
      { number: "301", type: "Apartment", floor: "3", area: "160" },
      { number: "302", type: "Apartment", floor: "3", area: "160" },
    ],
  },
  {
    key: "olaya",
    city: "Riyadh", district: "Al Olaya", street: "Olaya St", buildingNumber: "2956",
    postalCode: "12241", additionalNumber: "7710", deedNumber: "990000000202",
    units: [
      { number: "S1", type: "Shop", floor: "G", area: "85" },
      { number: "S2", type: "Shop", floor: "G", area: "70" },
      { number: "O1", type: "Office", floor: "1", area: "110" },
      { number: "O2", type: "Office", floor: "1", area: "95" },
    ],
  },
] as const;

// Contracts at different stages, dated relative to the day the office is seeded (months from today).
const CONTRACTS = [
  { building: "narjis", unit: "101", number: "90000000101", startIn: -4, rent: 48000, cycle: "monthly",
    tenant: { name: "Fahad Al-Qahtani", nationality: "Saudi", idType: "national_id", idLast4: "4821", mobile: "0550000101" } }, // running
  { building: "narjis", unit: "102", number: "90000000102", startIn: -11, rent: 54000, cycle: "semi_annual",
    tenant: { name: "Sara Al-Harbi", nationality: "Saudi", idType: "national_id", idLast4: "7310", mobile: "0550000102" } }, // ends within a month
  { building: "narjis", unit: "201", number: "90000000103", startIn: -14, rent: 46000, cycle: "quarterly",
    tenant: { name: "Omar Siddiqui", nationality: "Pakistani", idType: "iqama", idLast4: "5096", mobile: "0550000103" } }, // ended
  { building: "narjis", unit: "301", number: "90000000104", startIn: 1, rent: 62000, cycle: "semi_annual",
    tenant: { name: "Khalid Al-Dosari", nationality: "Saudi", idType: "national_id", idLast4: "2264", mobile: "0550000104" } }, // starts next month
  { building: "olaya", unit: "S1", number: "90000000105", startIn: -2, rent: 90000, cycle: "quarterly",
    tenant: { name: "Ahmed Mansour", nationality: "Egyptian", idType: "iqama", idLast4: "6638", mobile: "0550000105" } }, // running
  { building: "olaya", unit: "O1", number: "90000000106", startIn: -7, rent: 75000, cycle: "annual",
    tenant: { name: "Noura Al-Shehri", nationality: "Saudi", idType: "national_id", idLast4: "9142", mobile: "0550000106" } }, // running
] as const;

// First day of the month, `months` from `today`, as YYYY-MM-DD (UTC).
function monthStart(today: Date, months: number) {
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + months, 1));
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addMonths = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate()));

// Added together with the sample activity below: two leases close to their end.
const ENDING = [
  { building: "narjis", unit: "202", number: "90000000107", startIn: -10, rent: 55000, cycle: "semi_annual",
    tenant: { name: "Reem Al-Zahrani", nationality: "Saudi", idType: "national_id", idLast4: "3375", mobile: "0550000107" } },
  { building: "narjis", unit: "302", number: "90000000108", startIn: -9, rent: 60000, cycle: "quarterly",
    tenant: { name: "Yousef Al-Ghamdi", nationality: "Saudi", idType: "national_id", idLast4: "8052", mobile: "0550000108" } },
] as const;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type SampleContract = (typeof CONTRACTS)[number] | (typeof ENDING)[number];

async function addContract(tx: Tx, officeId: string, unitId: string, c: SampleContract, today: Date) {
  const [tenant] = await tx.insert(tenants).values({ officeId, ...c.tenant }).returning({ id: tenants.id });
  const start = monthStart(today, c.startIn);
  const end = new Date(addMonths(start, 12).getTime() - 86_400_000);
  const [contract] = await tx
    .insert(contracts)
    .values({
      officeId, unitId, tenantId: tenant.id, contractNumber: c.number,
      startDate: iso(start), endDate: iso(end), annualRent: String(c.rent), paymentCycle: c.cycle, source: "demo",
    })
    .returning({ id: contracts.id });
  const per = INSTALLMENTS_PER_YEAR[c.cycle as Cycle];
  await tx.insert(installments).values(
    Array.from({ length: per }, (_, i) => ({
      officeId, contractId: contract.id, sequence: i + 1, dueDate: iso(addMonths(start, (12 / per) * i)), amount: String(c.rent / per),
    })),
  );
}

export type DemoSeedResult = { userCreated: boolean; passwordReset: boolean; officeCreated: boolean; sampleDataAdded: boolean; activityAdded: boolean };

export async function seedDemo(db: Db, today = new Date()): Promise<DemoSeedResult> {
  const result: DemoSeedResult = { userCreated: false, passwordReset: false, officeCreated: false, sampleDataAdded: false, activityAdded: false };

  // 1. The user, email already verified.
  let [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, DEMO_EMAIL)).limit(1);
  if (!user) {
    [user] = await db.insert(users).values({ id: crypto.randomUUID(), name: DEMO_NAME, email: DEMO_EMAIL, emailVerified: true }).returning({ id: users.id });
    result.userCreated = true;
  } else {
    await db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
  }

  // 2. The password login, the same way Better Auth stores it (provider "credential", argon2id hash).
  const [login] = await db
    .select({ id: accounts.id, password: accounts.password })
    .from(accounts)
    .where(and(eq(accounts.userId, user.id), eq(accounts.providerId, "credential")))
    .limit(1);
  if (!login) {
    await db.insert(accounts).values({ id: crypto.randomUUID(), userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(DEMO_PASSWORD) });
  } else if (!login.password || !(await verifyPassword({ hash: login.password, password: DEMO_PASSWORD }).catch(() => false))) {
    await db.update(accounts).set({ password: await hashPassword(DEMO_PASSWORD) }).where(eq(accounts.id, login.id));
    result.passwordReset = true;
  }

  // 3. Its own office, admin role, on the free plan.
  let [member] = await db.select({ id: memberships.id, officeId: memberships.officeId }).from(memberships).where(eq(memberships.userId, user.id)).limit(1);
  if (!member) {
    member = await db.transaction(async (tx) => {
      const [office] = await tx.insert(offices).values({ name: DEMO_OFFICE_NAME }).returning({ id: offices.id });
      const [m] = await tx.insert(memberships).values({ officeId: office.id, userId: user.id, role: "admin" }).returning({ id: memberships.id });
      return { id: m.id, officeId: office.id };
    });
    result.officeCreated = true;
  }
  const officeId = member.officeId;
  await db
    .update(offices)
    .set({ name: DEMO_OFFICE_NAME, paid: false, paidUnits: null, paidAt: null, stripeCustomerId: null, stripeSubscriptionId: null })
    .where(eq(offices.id, officeId));

  // 4. Sample data, only into an empty office.
  const [{ n }] = await db.select({ n: count() }).from(buildings).where(eq(buildings.officeId, officeId));
  if (n === 0) {
    await db.transaction(async (tx) => {
      const unitIds = new Map<string, string>();
      for (const b of BUILDINGS) {
        const [building] = await tx
          .insert(buildings)
          .values({ officeId, city: b.city, district: b.district, street: b.street, buildingNumber: b.buildingNumber, postalCode: b.postalCode, additionalNumber: b.additionalNumber, deedNumber: b.deedNumber })
          .returning({ id: buildings.id });
        for (const u of b.units) {
          const [unit] = await tx
            .insert(units)
            .values({ officeId, buildingId: building.id, unitNumber: u.number, unitType: u.type, floor: u.floor, areaSqm: u.area })
            .returning({ id: units.id });
          unitIds.set(`${b.key}/${u.number}`, unit.id);
        }
      }
      for (const c of CONTRACTS) await addContract(tx, officeId, unitIds.get(`${c.building}/${c.unit}`)!, c, today);
    });
    result.sampleDataAdded = true;
  }

  result.activityAdded = await addActivity(db, officeId, member.id, today);

  // 6. Every demo tenant can log in at /login/tenant, and nobody stays locked out by a visitor's guesses.
  await db.update(tenantAccess).set({ failedAttempts: 0 }).where(eq(tenantAccess.officeId, officeId));
  const closed = await db.select({ id: tenants.id }).from(tenants).leftJoin(tenantAccess, eq(tenantAccess.tenantId, tenants.id)).where(and(eq(tenants.officeId, officeId), isNull(tenantAccess.id)));
  for (const { id } of closed) {
    const t = newToken();
    await db.insert(tenantAccess).values({ officeId, tenantId: id, tokenHash: t.hash, tokenEnc: t.enc });
  }
  return result;
}

// 5. Day-to-day activity (requests, tasks, messages, costs, owners), once, and only while the
// original sample buildings are still there. A demo office seeded before these pages existed gets it too.
async function addActivity(db: Db, officeId: string, adminId: string, today: Date) {
  const [{ n }] = await db.select({ n: count() }).from(maintenanceRequests).where(eq(maintenanceRequests.officeId, officeId));
  if (n > 0) return false;
  const rows = await db
    .select({ unitId: units.id, number: units.unitNumber, buildingId: buildings.id, deed: buildings.deedNumber, tenantId: contracts.tenantId, contractId: contracts.id, contractNumber: contracts.contractNumber })
    .from(units)
    .innerJoin(buildings, eq(buildings.id, units.buildingId))
    .leftJoin(contracts, eq(contracts.unitId, units.id))
    .where(eq(units.officeId, officeId));
  const unit = (key: "narjis" | "olaya", number: string) => rows.find((r) => r.deed === BUILDINGS.find((b) => b.key === key)!.deedNumber && r.number === number);
  const u = { u101: unit("narjis", "101"), u102: unit("narjis", "102"), u202: unit("narjis", "202"), u302: unit("narjis", "302"), s1: unit("olaya", "S1"), o1: unit("olaya", "O1") };
  if (Object.values(u).some((x) => !x) || !u.u101!.tenantId || !u.s1!.tenantId || !u.o1!.tenantId) return false;
  const at = (days: number, hour = 9) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days, hour));
  const day = (days: number) => iso(at(days));
  const narjis = u.u101!.buildingId;
  const olaya = u.s1!.buildingId;

  await db.transaction(async (tx) => {
    // A second person to assign work to. No password record, so this account can't be signed in to.
    let [tech] = await tx.select({ id: users.id }).from(users).where(eq(users.email, "technician@demo.invalid")).limit(1);
    if (!tech) [tech] = await tx.insert(users).values({ id: crypto.randomUUID(), name: "Majed Al-Otaibi", email: "technician@demo.invalid" }).returning({ id: users.id });
    const [techMember] = await tx.insert(memberships).values({ officeId, userId: tech.id, role: "staff" }).returning({ id: memberships.id });

    for (const c of ENDING) {
      const target = c.unit === "202" ? u.u202! : u.u302!;
      if (!target.contractId) await addContract(tx, officeId, target.unitId, c, today);
    }
    const ending = await tx.select({ id: contracts.id, number: contracts.contractNumber, endDate: contracts.endDate }).from(contracts).where(eq(contracts.officeId, officeId));

    const [owner] = await tx.insert(owners).values({ officeId, name: "Abu Salman", mobile: "0550000201", note: "Prefers WhatsApp in the evening" }).returning({ id: owners.id });
    await tx.update(buildings).set({ ownerId: owner.id }).where(eq(buildings.id, narjis));
    await tx.update(offices).set({ approvalLimit: "1000", city: "Riyadh", phone: "0112345678" }).where(eq(offices.id, officeId));

    const REQUESTS = [
      { unit: u.u101!, category: "ac", text: "The bedroom AC runs but doesn't cool", when: "After 5 pm", status: "new", days: -1 },
      { unit: u.s1!, category: "electrical", text: "The shop sign light keeps flickering", when: null, status: "assigned", days: -3, visit: 1 },
      { unit: u.u101!, category: "plumbing", text: "Water leaking under the kitchen sink", when: "Any time", status: "in_progress", days: -5, visit: 0 },
      { unit: u.u101!, category: "ac", text: "Living room AC dripping water", when: null, status: "done", days: -48, done: -46, rating: 5, note: "Quick and clean work" },
      { unit: u.o1!, category: "appliance", text: "The office door lock is stuck", when: null, status: "done", days: -30, done: -27, rating: 4, note: null },
    ] as const;
    const ids: string[] = [];
    for (const r of REQUESTS) {
      const [row] = await tx
        .insert(maintenanceRequests)
        .values({
          officeId, unitId: r.unit.unitId, tenantId: r.unit.tenantId, category: r.category, description: r.text, preferredTime: r.when, status: r.status,
          assigneeId: r.status === "new" ? null : techMember.id, scheduledFor: "visit" in r ? day(r.visit) : null, createdAt: at(r.days),
          completedAt: "done" in r ? at(r.done, 14) : null, rating: "rating" in r ? r.rating : null, ratingNote: "note" in r ? r.note : null,
        })
        .returning({ id: maintenanceRequests.id });
      ids.push(row.id);
      const steps = (["new", "assigned", "in_progress", "done"] as const).slice(0, ["new", "assigned", "in_progress", "done"].indexOf(r.status) + 1);
      await tx.insert(requestEvents).values(
        steps.map((status, i) => ({
          officeId, requestId: row.id, status, actor: status === "new" ? "Tenant" : status === "assigned" ? DEMO_NAME : "Majed Al-Otaibi",
          createdAt: "done" in r && status === "done" ? at(r.done, 14) : at(r.days, 9 + i),
        })),
      );
    }

    await tx.insert(tasks).values([
      { officeId, title: "Check the fire extinguishers", buildingId: narjis, assigneeId: techMember.id, dueDate: day(0), createdBy: DEMO_NAME },
      { officeId, title: "Get two quotes for the elevator service", buildingId: olaya, assigneeId: adminId, dueDate: day(3), createdBy: DEMO_NAME },
      { officeId, title: "Photograph the empty units", details: "O2 and S2, daylight if possible", buildingId: olaya, assigneeId: techMember.id, dueDate: day(6), createdBy: DEMO_NAME },
      { officeId, title: "Replace the entrance lights", buildingId: narjis, assigneeId: techMember.id, dueDate: day(-4), doneAt: at(-4, 13), createdBy: DEMO_NAME },
    ]);

    await tx.insert(announcements).values([
      { officeId, buildingId: narjis, title: "Water tank cleaning", body: "Water will be off on Thursday from 9 am to 12 pm while we clean the tanks. Please store what you need.", createdBy: DEMO_NAME, createdAt: at(-2) },
      { officeId, buildingId: null, title: "New office hours", body: "The office is open from 9 am to 5 pm, Sunday to Thursday.", createdBy: DEMO_NAME, createdAt: at(-20) },
    ]);

    await tx.insert(chatMessages).values([
      { officeId, tenantId: u.u101!.tenantId!, fromTenant: true, author: "Fahad Al-Qahtani", body: "Hello, when will someone come to look at the AC?", createdAt: at(-1, 10) },
      { officeId, tenantId: u.o1!.tenantId!, fromTenant: true, author: "Noura Al-Shehri", body: "Can I get a second parking spot?", createdAt: at(-6, 8), readAt: at(-6, 9) },
      { officeId, tenantId: u.o1!.tenantId!, fromTenant: false, author: DEMO_NAME, body: "Yes, spot 14 is free from next week. I'll reserve it for you.", createdAt: at(-6, 9) },
    ]);

    await tx.insert(costs).values([
      { officeId, buildingId: narjis, requestId: ids[3], category: "maintenance", description: "AC drain cleaning and gas refill", vendor: "Cool Air Services", amount: "380", costDate: day(-46), createdBy: "Majed Al-Otaibi" },
      { officeId, buildingId: olaya, requestId: ids[4], category: "maintenance", description: "New door lock", vendor: "Al Bina Hardware", amount: "145", costDate: day(-27), createdBy: "Majed Al-Otaibi" },
      { officeId, buildingId: narjis, category: "utilities", description: "Shared electricity bill", vendor: "Electricity company", amount: "920", costDate: day(-12), createdBy: DEMO_NAME },
      { officeId, buildingId: olaya, category: "subscription", description: "Elevator maintenance contract, quarterly", vendor: "Elevator company", amount: "1500", costDate: day(-20), createdBy: DEMO_NAME, status: "approved", decidedBy: DEMO_NAME, decidedAt: at(-20) },
      { officeId, buildingId: narjis, category: "purchase", description: "Replace the water pump", vendor: "Al Bina Hardware", amount: "2400", costDate: day(-1), createdBy: "Majed Al-Otaibi", status: "pending" },
    ]);

    const lease = (number: string) => ending.find((c) => c.number === number);
    const offerFor = lease("90000000107");
    if (offerFor) {
      const start = new Date(Date.parse(offerFor.endDate) + 86_400_000);
      await tx.insert(renewalOffers).values({ officeId, contractId: offerFor.id, newRent: "57000", newStart: iso(start), newEnd: iso(new Date(addMonths(start, 12).getTime() - 86_400_000)), createdAt: at(-2) });
    }
    const leaving = lease("90000000108");
    if (leaving) await tx.insert(moveOuts).values({ officeId, contractId: leaving.id, moveOutDate: leaving.endDate, inspected: true });
  });
  return true;
}
