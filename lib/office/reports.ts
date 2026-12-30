import type { Db } from "@/db";
import { riyadhDay, type OfficeCtx } from "./context";
import { listBuildings, listContracts, listInstallments, listUnits } from "./properties";
import { listCosts, listRequests } from "./work";

const monthOf = (iso: string) => iso.slice(0, 7);
export function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

const sumBy = <T,>(rows: T[], key: (r: T) => string, value: (r: T) => number) => {
  const out = new Map<string, number>();
  for (const r of rows) out.set(key(r), (out.get(key(r)) ?? 0) + value(r));
  return [...out].map(([k, total]) => ({ key: k, total })).sort((a, b) => b.total - a.total);
};

// Everything on the reports page for the last `months` months, this one included.
export async function officeReport(db: Db, ctx: OfficeCtx, months: number) {
  const day = riyadhDay();
  const since = addMonths(monthOf(day), 1 - months);
  const [buildings, units, contracts, installments, costs, requests] = await Promise.all([
    listBuildings(db, ctx), listUnits(db, ctx), listContracts(db, ctx), listInstallments(db, ctx), listCosts(db, ctx), listRequests(db, ctx),
  ]);
  const occupied = new Set(contracts.filter((c) => c.startDate <= day && c.endDate >= day).map((c) => c.unitId));
  const inPeriod = (iso: string) => monthOf(iso) >= since && monthOf(iso) <= monthOf(day);
  const spent = costs.filter((c) => (c.status === "logged" || c.status === "approved") && inPeriod(c.costDate));
  const recent = requests.filter((r) => inPeriod(riyadhDay(r.createdAt)) && r.status !== "cancelled");
  const finished = recent.filter((r) => r.completedAt);
  const rated = recent.filter((r) => r.rating);
  const due = installments.filter((i) => inPeriod(i.dueDate));
  const nameOf = new Map(buildings.map((b) => [b.id, b]));

  // The same kind of problem in the same unit, twice or more in a year: worth replacing, not fixing again.
  const yearAgo = addMonths(monthOf(day), -11);
  const repeats = sumBy(
    requests.filter((r) => r.status !== "cancelled" && r.category !== "complaint" && r.category !== "other" && monthOf(riyadhDay(r.createdAt)) >= yearAgo),
    (r) => `${r.unitId}|${r.category}`,
    () => 1,
  )
    .filter((r) => r.total >= 2)
    .map((r) => ({ count: r.total, request: requests.find((q) => `${q.unitId}|${q.category}` === r.key)! }));

  return {
    units: units.length,
    occupied: occupied.size,
    expectedRent: due.reduce((n, i) => n + Number(i.amount), 0),
    spent: spent.reduce((n, c) => n + Number(c.amount), 0),
    byCategory: sumBy(spent, (c) => c.category, (c) => Number(c.amount)),
    byBuilding: buildings
      .map((b) => ({
        building: nameOf.get(b.id)!,
        units: units.filter((u) => u.buildingId === b.id).length,
        occupied: units.filter((u) => u.buildingId === b.id && occupied.has(u.id)).length,
        rent: due.filter((i) => i.buildingId === b.id).reduce((n, i) => n + Number(i.amount), 0),
        spent: spent.filter((c) => c.buildingId === b.id).reduce((n, c) => n + Number(c.amount), 0),
      })),
    requests: recent.length,
    requestsByCategory: sumBy(recent, (r) => r.category, () => 1),
    openRequests: requests.filter((r) => r.status !== "done" && r.status !== "cancelled").length,
    avgDays: finished.length ? finished.reduce((n, r) => n + (r.completedAt!.getTime() - r.createdAt.getTime()) / 86_400_000, 0) / finished.length : null,
    avgRating: rated.length ? rated.reduce((n, r) => n + r.rating!, 0) / rated.length : null,
    ratings: rated.length,
    repeats,
  };
}

// Due dates from the 12 months before this one, newest first. Only what the contracts said was due:
// whether it was paid is in Ejar.
export async function earlierRent(db: Db, ctx: OfficeCtx) {
  const first = monthOf(riyadhDay());
  const since = addMonths(first, -12);
  return (await listInstallments(db, ctx)).filter((r) => monthOf(r.dueDate) < first && monthOf(r.dueDate) >= since).reverse();
}

// Expected rent, month by month, from this month on.
export async function expectedRent(db: Db, ctx: OfficeCtx, months = 12) {
  const rows = await listInstallments(db, ctx);
  const first = monthOf(riyadhDay());
  return Array.from({ length: months }, (_, i) => addMonths(first, i)).map((month) => {
    const due = rows.filter((r) => monthOf(r.dueDate) === month);
    return { month, due, total: due.reduce((n, r) => n + Number(r.amount), 0) };
  });
}
