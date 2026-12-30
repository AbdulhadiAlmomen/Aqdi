import { AuthShell } from "@/components/AuthShell";
import { AuthSwitch } from "@/components/AuthSwitch";
import { TenantLoginForm } from "@/components/TenantLoginForm";
import { T } from "@/lib/i18n";

export default function TenantLoginPage() {
  return (
    <AuthShell>
      <AuthSwitch current="tenant" />
      <h1><T k="tlogin.title" /></h1>
      <p><T k="tlogin.subtitle" /></p>
      <TenantLoginForm />
      <p className="auth-alt"><T k="tlogin.help" /></p>
    </AuthShell>
  );
}
