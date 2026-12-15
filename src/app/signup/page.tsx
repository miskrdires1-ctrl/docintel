import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { Logo } from "@/components/logo";
import { AuthForm, DemoButton } from "@/components/auth-form";
import { getCurrentUser } from "@/lib/auth";
import { demoEnabled, signupMode } from "@/lib/signup-policy";

export const metadata = { title: "Create account" };

export default async function SignupPage() {
  const user = await getCurrentUser();
  if (user) redirect("/app");

  const mode = signupMode();
  const closed = mode === "closed";

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-surface">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(30,99,187,0.08),transparent_60%)]" />
      <header className="relative z-10 flex items-center justify-between px-6 py-5">
        <Logo />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-800"
        >
          <ArrowLeft size={14} /> Back to home
        </Link>
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-6 pb-16">
        <div className="w-full max-w-[420px]">
          <div className="card p-7">
            {closed ? (
              <>
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-ink-500">
                  <Lock size={18} />
                </span>
                <h1 className="mt-4 text-[22px] font-semibold tracking-tight text-ink-900">
                  Sign-up is closed
                </h1>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-500">
                  This workspace is invitation-only right now. You can still explore the read-only
                  demo with seeded documents, or sign in if you already have an account.
                </p>
                <div className="mt-5 space-y-2.5">
                  {demoEnabled() && <DemoButton label="Try the demo workspace" />}
                  <Link href="/login" className="btn-primary w-full py-2.5">
                    Sign in
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h1 className="text-[22px] font-semibold tracking-tight text-ink-900">
                  Create your account
                </h1>
                <p className="mt-1 text-[13.5px] text-ink-500">
                  {mode === "allowlist"
                    ? "Sign-up is limited to invited email addresses."
                    : "Upload your first documents in under a minute."}
                </p>
                <div className="mt-6">
                  <AuthForm mode="signup" />
                </div>
              </>
            )}
          </div>
          {!closed && (
            <p className="mt-4 text-center text-[11.5px] text-ink-400">
              The first account on a fresh workspace becomes the administrator; later accounts join
              as members. An administrator can change your role later.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
