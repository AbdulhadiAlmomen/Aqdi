import { getDb } from "@/db";
import { fileResponse } from "@/lib/office/files";
import { portalFileAllowed, portalTenant } from "@/lib/office/portal";

// A file on the tenant's page, for the browser that passed the digits check.
export async function GET(_request: Request, { params }: RouteContext<"/t/[token]/files/[id]">) {
  const { token, id } = await params;
  const { access, open } = await portalTenant(token);
  if (!access || !open || !(await portalFileAllowed(getDb(), access, id))) return new Response("Not found", { status: 404 });
  return fileResponse(getDb(), access.officeId, id);
}
