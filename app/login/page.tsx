import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAuthConfigured } from "@/lib/auth";
import { isAuthenticated } from "@/lib/session";
import LoginForm from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
};

type Props = {
  searchParams: Promise<{ next?: string | string[] }>;
};

function safeNext(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/";
  }
  if (value === "/login" || value.startsWith("/login?") || value.startsWith("/login/")) {
    return "/";
  }
  return value;
}

export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams;
  const nextPath = safeNext(params.next);

  if (await isAuthenticated()) {
    redirect(nextPath);
  }

  return (
    <section className="panel narrow login-panel">
      <h1>Sign in</h1>
      <p className="muted">Enter your username and password to open the documentation.</p>
      {isAuthConfigured() ? (
        <LoginForm nextPath={nextPath} />
      ) : (
        <p className="error" role="alert">
          ADMIN_PASSWORD is not set on the server. Add it (and optionally ADMIN_USERNAME) as an
          environment variable in the container settings and restart the container.
        </p>
      )}
    </section>
  );
}
