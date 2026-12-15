import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/logo";
import { AuthForm } from "@/components/auth-form";
import { getCurrentUser } from "@/lib/auth";
import { demoEnabled, signupMode } from "@/lib/signup-policy";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/app");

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
            <h1 className="text-[22px] font-semibold tracking-tight text-ink-900">Welcome back</h1>
            <p className="mt-1 text-[13.5px] text-ink-500">
              Sign in to your document workspace.
            </p>
            <div className="mt-6">
              <AuthForm
                mode="login"
                signupEnabled={signupMode() !== "closed"}
                demoEnabled={demoEnabled()}
              />
            </div>
          </div>
          <p className="mt-4 text-center text-[11.5px] text-ink-400">
            Need help? <Link href="/contact" className="font-medium text-brand-600 hover:text-brand-700">Contact support</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
