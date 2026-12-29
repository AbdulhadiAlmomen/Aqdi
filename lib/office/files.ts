import { and, desc, eq, or, sum } from "drizzle-orm";
import type { Db } from "@/db";
import { buildings, costs, FILE_KINDS, files, offices, tenants, units, maintenanceRequests } from "@/db/schema";
import { decrypt, encrypt } from "@/lib/crypto";
import { inScope, OpError, ownBuilding, ownTenant, tenantInScope, type OfficeCtx } from "./context";
import { oneOf } from "./work";

export const MAX_FILE = 4 * 1024 * 1024; // Vercel caps request bodies at 4.5 MB.
const QUOTA = { free: 20 * 1024 * 1024, paid: 200 * 1024 * 1024 };

// The type comes from the file's own first bytes, never from its name or what the browser says.
export function sniff(b: Uint8Array): string | null {
  const head = String.fromCharCode(...b.slice(0, 12));
  if (head.startsWith("%PDF")) return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (head.startsWith("\x89PNG")) return "image/png";
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WEBP") return "image/webp";
  return null;
}

export type FileLinks = { buildingId?: string | null; tenantId?: string | null; requestId?: string | null; costId?: string | null; sharedWithTenant?: boolean };

// An empty file input arrives as a zero-byte File: that's "nothing attached", not an error.
export const attached = (v: FormDataEntryValue | null): v is File => v instanceof File && v.size > 0;

// Reads and checks an upload before anything else is written, so a bad file can't leave half a record.
export async function readUpload(file: File) {
  if (file.size > MAX_FILE) throw new OpError("importError.tooLarge");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniff(bytes);
  if (!mime) throw new OpError("op.fileType");
  return { bytes, mime, name: file.name.replace(/[\u0000-\u001f"\\/]/g, "").slice(0, 160) || "file" };
}
export type Upload = Awaited<ReturnType<typeof readUpload>>;

export async function usedBytes(db: Db, officeId: string) {
  const [[u], [o]] = await Promise.all([
    db.select({ n: sum(files.size) }).from(files).where(eq(files.officeId, officeId)),
    db.select({ paid: offices.paid }).from(offices).where(eq(offices.id, officeId)).limit(1),
  ]);
  return { used: Number(u.n ?? 0), quota: o?.paid ? QUOTA.paid : QUOTA.free };
}

export async function roomFor(db: Db, officeId: string, upload: Upload) {
  const { used, quota } = await usedBytes(db, officeId);
  if (used + upload.bytes.length > quota) throw new OpError("op.storageFull");
}

// Callers check that every linked id belongs to the office first.
export async function storeFile(db: Db, officeId: string, by: string, kind: string, upload: Upload, links: FileLinks) {
  await db.insert(files).values({
    officeId, kind: oneOf(FILE_KINDS, kind), name: upload.name, mime: upload.mime, size: upload.bytes.length, data: encrypt(upload.bytes), uploadedBy: by, ...links,
  });
}

export async function addDocument(db: Db, ctx: OfficeCtx, v: { kind: string; tenantId: string; buildingId: string; shared: boolean }, upload: Upload) {
  if (v.tenantId) await ownTenant(db, ctx, v.tenantId);
  if (v.buildingId) await ownBuilding(db, ctx, v.buildingId);
  if (ctx.scope && !v.tenantId && !v.buildingId) throw new OpError("op.pickBuilding");
  if (v.shared && !v.tenantId) throw new OpError("op.shareNeedsTenant");
  await roomFor(db, ctx.officeId, upload);
  await storeFile(db, ctx.officeId, ctx.name, v.kind, upload, { tenantId: v.tenantId || null, buildingId: v.buildingId || null, sharedWithTenant: v.shared });
}

const meta = {
  id: files.id, kind: files.kind, name: files.name, mime: files.mime, size: files.size, createdAt: files.createdAt, uploadedBy: files.uploadedBy, shared: files.sharedWithTenant,
  requestId: files.requestId, costId: files.costId, tenantId: files.tenantId, tenantName: tenants.name, buildingId: buildings.id, buildingNumber: buildings.buildingNumber, district: buildings.district,
};

// A file is reached through its building, tenant, request or cost; limited staff need one of them in scope.
function visible(db: Db, ctx: OfficeCtx) {
  if (!ctx.scope) return eq(files.officeId, ctx.officeId);
  const scoped = or(
    inScope(ctx, files.buildingId),
    inScope(ctx, units.buildingId),
    inScope(ctx, costs.buildingId),
    tenantInScope(ctx),
  );
  return and(eq(files.officeId, ctx.officeId), scoped);
}

export function listFiles(db: Db, ctx: OfficeCtx, only: { id?: string; tenantId?: string } = {}) {
  return db
    .select(meta)
    .from(files)
    .leftJoin(tenants, eq(tenants.id, files.tenantId))
    .leftJoin(buildings, eq(buildings.id, files.buildingId))
    .leftJoin(maintenanceRequests, eq(maintenanceRequests.id, files.requestId))
    .leftJoin(units, eq(units.id, maintenanceRequests.unitId))
    .leftJoin(costs, eq(costs.id, files.costId))
    .where(and(visible(db, ctx), only.id ? eq(files.id, only.id) : undefined, only.tenantId ? eq(files.tenantId, only.tenantId) : undefined))
    .orderBy(desc(files.createdAt));
}

export async function deleteFile(db: Db, ctx: OfficeCtx, id: string) {
  if (!(await listFiles(db, ctx, { id })).length) throw new OpError("op.notFound");
  await db.delete(files).where(and(eq(files.id, id), eq(files.officeId, ctx.officeId)));
}

// The file itself, decrypted. The caller has already decided this person may see it.
export async function fileResponse(db: Db, officeId: string, id: string) {
  const [f] = await db.select().from(files).where(and(eq(files.id, id), eq(files.officeId, officeId))).limit(1);
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(decrypt(f.data)), {
    headers: {
      "Content-Type": f.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
