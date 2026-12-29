import { getDb } from "@/db";
import { getCurrentMember } from "@/lib/dal";
import { fileResponse, listFiles } from "@/lib/office/files";

// An office file, for a signed-in member who may see it.
export async function GET(_request: Request, { params }: RouteContext<"/api/files/[id]">) {
  const { id } = await params;
  const member = await getCurrentMember();
  if (!member) return new Response("Not found", { status: 404 });
  const db = getDb();
  if (!(await listFiles(db, member, { id })).length) return new Response("Not found", { status: 404 });
  return fileResponse(db, member.officeId, id);
}
