import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { getAuth } from "./auth";
import type { OfficeCtx } from "./office/context";
import { findMembership, forOffice } from "./offices";

export type CurrentMember = {
  userId: string;
  name: string;
  email: string;
  officeId: string;
  officeName: string;
  role: "admin" | "staff";
  memberId: string;
  scope: string[] | null;
};

// The signed-in user and their office, checked against the database on every call
// (the cookie alone is never trusted). Null when signed out or the session expired.
export const getCurrentMember = cache(async (): Promise<CurrentMember | null> => {
  // Read the request first: it marks this as per-request work, so the build never runs past it.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const membership = await findMembership(getDb(), session.user.id);
  if (!membership) return null;
  return { userId: session.user.id, name: session.user.name, email: session.user.email, ...membership };
});

export async function requireMember(): Promise<CurrentMember> {
  const member = await getCurrentMember();
  if (!member) redirect("/login");
  return member;
}

// Office data for the signed-in user only. Pages should get office data through this.
export async function currentOffice() {
  const member = await requireMember();
  return { member, data: forOffice(getDb(), member.officeId) };
}

// For lib/office: the database handle and who is asking.
export async function officeContext() {
  const member = await requireMember();
  return { db: getDb(), member, ctx: member satisfies OfficeCtx as OfficeCtx };
}

// Pages only an office admin may open.
export async function adminContext() {
  const c = await officeContext();
  if (c.member.role !== "admin") redirect("/dashboard");
  return c;
}
