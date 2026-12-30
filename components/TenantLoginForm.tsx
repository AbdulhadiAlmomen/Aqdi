"use client";

import Link from "next/link";
import { useActionState } from "react";
import { tenantLogIn } from "@/app/actions/portal";
import { T } from "@/lib/i18n";

// Mobile number and the last 4 digits of the ID on the contract. No password to forget.
export function TenantLoginForm() {
  const [state, action, pending] = useActionState(tenantLogIn, {});
  if (state.pages) {
    return (
      <div className="auth-form">
        <p><T k="tlogin.choose" /></p>
        {state.pages.map((p) => <Link key={p.token} href={`/t/${p.token}`} className="btn btn-quiet">{p.officeName}</Link>)}
      </div>
    );
  }
  return (
    <form action={action} noValidate className="auth-form">
      <label className="form-field">
        <span className="form-label"><T k="common.mobile" /></span>
        <input name="mobile" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="05XXXXXXXX" defaultValue={state.mobile} />
      </label>
      <label className="form-field">
        <span className="form-label"><T k="tlogin.digits" /></span>
        <input name="digits" inputMode="numeric" maxLength={4} autoComplete="off" dir="ltr" className="digits" />
      </label>
      {state.error && <p className="form-error" role="alert"><T k={state.error} /></p>}
      <button className="btn btn-primary form-submit" type="submit" disabled={pending}><T k={pending ? "common.wait" : "login.submit"} /></button>
    </form>
  );
}
