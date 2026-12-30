"use server";

import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/actions/auth";
import type { ActionState } from "@/components/ActionForm";
import { getDb, type Db } from "@/db";
import { users } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import type { MessageKey } from "@/lib/i18n";
import { OpError } from "@/lib/office/context";
import * as portal from "@/lib/office/portal";
import { acceptInvite, findInvite, isDemoOffice } from "@/lib/office/team";
import { decideByToken } from "@/lib/office/work";
import { attached } from "@/lib/office/files";

// Actions for people without an office account: tenants (private link), property owners (approval
// link) and people joining a team (invite link). Each one starts from its link's token.

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
};

async function guard(work: () => Promise<void>, ok: MessageKey): Promise<ActionState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof OpError) return { error: error.key };
    console.error("link action failed", error);
    return { error: "error.generic" };
  }
  refresh();
  return { ok };
}
const asTenant = (form: FormData, ok: MessageKey, work: (db: Db, t: portal.PortalTenant) => Promise<void>) =>
  guard(async () => work(getDb(), await portal.requirePortal(text(form, "token"))), ok);

type S = ActionState;
export async function enterPortal(_: S, f: FormData) {
  return guard(() => portal.openPortal(text(f, "token"), text(f, "digits")), "op.saved");
}
export type TenantLoginState = { error?: MessageKey; mobile?: string; pages?: { token: string; officeName: string }[] };
export async function tenantLogIn(_: TenantLoginState, f: FormData): Promise<TenantLoginState> {
  const mobile = text(f, "mobile");
  const digits = text(f, "digits");
  if (!mobile || !digits) return { error: "error.required", mobile };
  let pages;
  try {
    pages = await portal.logInTenant(mobile, digits);
  } catch (error) {
    console.error("tenant log-in failed", error);
    return { error: "error.generic", mobile };
  }
  // One message for every miss, so the form doesn't tell strangers whose number is registered.
  if (!pages.length) return { error: "tlogin.failed", mobile };
  if (pages.length === 1) redirect(`/t/${pages[0].token}`);
  return { pages };
}
export async function tenantLogOut() {
  await portal.closePortal();
  redirect("/login/tenant");
}
export async function tenantRequest(_: S, f: FormData) {
  return asTenant(f, "portal.requestSent", async (db, t) => {
    if (attached(f.get("photo")) && (await isDemoOffice(db, t.officeId))) throw new OpError("demo.fileOff");
    await portal.portalRequest(db, t, { unitId: text(f, "unitId"), category: text(f, "category"), description: text(f, "description"), preferredTime: text(f, "preferredTime") }, f.get("photo"));
  });
}
export async function tenantMessage(_: S, f: FormData) {
  return asTenant(f, "op.saved", (db, t) => portal.portalMessage(db, t, text(f, "body")));
}
// Opening the messages page clears its count in the side panel.
export async function tenantRead(token: string) {
  await portal.portalMarkRead(getDb(), await portal.requirePortal(String(token)));
  refresh();
}
export async function tenantRate(_: S, f: FormData) {
  return asTenant(f, "op.saved", (db, t) => portal.portalRate(db, t, text(f, "id"), Number(text(f, "rating")), text(f, "note")));
}
export async function tenantAccept(_: S, f: FormData) {
  return asTenant(f, "op.saved", (db, t) => portal.portalAnswerOffer(db, t, text(f, "id"), true));
}
export async function tenantDecline(_: S, f: FormData) {
  return asTenant(f, "op.saved", (db, t) => portal.portalAnswerOffer(db, t, text(f, "id"), false));
}

export async function ownerApprove(_: S, f: FormData) {
  return guard(() => decideByToken(getDb(), text(f, "token"), true), "op.saved");
}
export async function ownerReject(_: S, f: FormData) {
  return guard(() => decideByToken(getDb(), text(f, "token"), false), "op.saved");
}

export async function joinOffice(_: FormState, f: FormData): Promise<FormState> {
  const token = text(f, "token");
  const name = text(f, "name");
  const email = text(f, "email").toLowerCase();
  const password = String(f.get("password") ?? "");
  const values = { name, email };
  if (!name || !email || !password) return { error: "error.required", values };
  if (name.length > 120) return { error: "error.tooLong", values };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "error.email", values };
  if (password.length < 8) return { error: "error.passwordShort", values };
  if (password.length > 128) return { error: "error.passwordLong", values };
  const db = getDb();
  if (!(await findInvite(db, token))) return { error: "join.invalid", values };

  let userId: string;
  try {
    userId = (await getAuth().api.signUpEmail({ body: { name, email, password }, headers: await headers() })).user.id;
  } catch (error) {
    if (error instanceof APIError && (error.body as { code?: string } | undefined)?.code?.startsWith("USER_ALREADY_EXISTS")) return { error: "error.emailTaken", values };
    console.error("joining failed", error);
    return { error: "error.generic", values };
  }
  try {
    await acceptInvite(db, token, userId);
  } catch (error) {
    // No account without an office: undo the sign-up.
    await db.delete(users).where(eq(users.id, userId)).catch(() => {});
    if (error instanceof OpError) return { error: error.key, values };
    console.error("accepting the invite failed", error);
    return { error: "error.generic", values };
  }
  redirect("/dashboard");
}
