"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, PlayCircle } from "lucide-react";

export function DemoButton({ className, label = "Try the demo workspace" }: { className?: string; label?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startDemo() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "The demo is not available right now.");
        setLoading(false);
        return;
      }
      router.push("/app");
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again in a moment.");
      setLoading(false);
    }
  }

  return (
    <div className={className}>
      <button type="button" onClick={() => void startDemo()} disabled={loading} className="btn-secondary w-full">
        {loading ? <Loader2 size={15} className="animate-spin" /> : <PlayCircle size={15} />}
        {label}
      </button>
      {error && (
        <p className="mt-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-[12px] text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function AuthForm({
  mode,
  signupEnabled = true,
  demoEnabled = true,
}: {
  mode: "login" | "signup";
  signupEnabled?: boolean;
  demoEnabled?: boolean;
}) {
  const router = useRouter();
  const isLogin = mode === "login";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isLogin ? { email, password } : { name, email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        setLoading(false);
        return;
      }
      router.push("/app");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {!isLogin && (
        <div>
          <label htmlFor="name" className="label">
            Full name
          </label>
          <input
            id="name"
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Jordan Blake"
            autoComplete="name"
            required
            minLength={2}
          />
        </div>
      )}

      <div>
        <label htmlFor="email" className="label">
          Work email
        </label>
        <input
          id="email"
          type="email"
          className="input"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@company.com"
          autoComplete="email"
          required
        />
      </div>

      <div>
        <label htmlFor="password" className="label">
          Password
        </label>
        <input
          id="password"
          type="password"
          className="input"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={isLogin ? "Your password" : "At least 8 characters"}
          autoComplete={isLogin ? "current-password" : "new-password"}
          required
          minLength={isLogin ? 1 : 8}
        />
      </div>

      {error && (
        <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
          {error}
        </p>
      )}

      <button type="submit" className="btn-primary w-full py-2.5" disabled={loading}>
        {loading && <Loader2 size={15} className="animate-spin" />}
        {isLogin ? "Sign in" : "Create account"}
      </button>

      {isLogin && demoEnabled && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">
            Just looking around?
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-ink-500">
            Open the read-only demo workspace with seeded documents. Search, ask questions and
            export freely — uploads and edits are disabled.
          </p>
          <DemoButton className="mt-2.5" label="Try the demo workspace" />
        </div>
      )}

      <p className="text-center text-[12.5px] text-ink-500">
        {isLogin ? (
          signupEnabled ? (
            <>
              New here?{" "}
              <Link href="/signup" className="font-medium text-brand-600 hover:text-brand-700">
                Create an account
              </Link>
            </>
          ) : (
            "New accounts are invite-only. Ask an administrator for access."
          )
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-brand-600 hover:text-brand-700">
              Sign in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
