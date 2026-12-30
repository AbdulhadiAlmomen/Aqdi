import Link from "next/link";
import type { ReactNode } from "react";
import { enterPortal } from "@/app/actions/portal";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/office";
import { getDb } from "@/db";
import { T, type MessageKey } from "@/lib/i18n";
import { MAX_ATTEMPTS } from "@/lib/office/properties";
import { portalData, portalTenant, type PortalTenant } from "@/lib/office/portal";

export type View = { token: string; access: PortalTenant; d: Awaited<ReturnType<typeof portalData>> };

// Every tenant page goes through here: each one checks the browser itself, because a layout doesn't
// run again when moving between pages.
export async function portalPage(params: Promise<{ token: string }>, page: (v: View) => ReactNode | Promise<ReactNode>) {
  const { token } = await params;
  const { access, open } = await portalTenant(token);
  if (!access || !open) return <Gate token={token} access={access} />;
  return page({ token, access, d: await portalData(getDb(), access) });
}

function Gate({ token, access }: { token: string; access: PortalTenant | null }) {
  if (!access) {
    return (
      <div className="auth-card portal-gate">
        <h1><T k="portal.badLink" /></h1>
        <p><T k="portal.badLinkBody" /></p>
        <p className="auth-alt"><Link href="/login/tenant"><T k="tlogin.title" /></Link></p>
      </div>
    );
  }
  return (
    <div className="auth-card portal-gate">
      <h1><T k="portal.title" vars={{ office: access.officeName }} /></h1>
      {access.failedAttempts >= MAX_ATTEMPTS ? (
        <p className="form-error"><T k="portal.locked" /></p>
      ) : (
        <ActionForm action={enterPortal} submit="portal.enter" hidden={{ token }} className="auth-form" showOk={false}>
          <Field label={`portal.digits.${access.idType}` as MessageKey}>
            <input name="digits" inputMode="numeric" maxLength={4} autoComplete="off" dir="ltr" className="digits" />
          </Field>
        </ActionForm>
      )}
    </div>
  );
}
