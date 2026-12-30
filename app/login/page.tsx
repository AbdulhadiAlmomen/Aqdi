import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { AuthSwitch } from "@/components/AuthSwitch";
import { LoginForm } from "@/components/AuthForms";
import { T } from "@/lib/i18n";

export default function LoginPage() {
  return (
    <AuthShell>
      <AuthSwitch current="office" />
      <h1>
        <T k="login.title" />
      </h1>
      <p>
        <T k="login.subtitle" />
      </p>
      <LoginForm />
      <p className="auth-alt">
        <T k="login.noAccount" />{" "}
        <Link href="/signup">
          <T k="nav.start" />
        </Link>
      </p>
    </AuthShell>
  );
}
