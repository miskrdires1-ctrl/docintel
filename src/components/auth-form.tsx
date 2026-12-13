"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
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

  function fillDemo(demoEmail: string, demoPassword: string) {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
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
        {isLogin ? "Sign in" : "Create workspace"}
      </button>

      {isLogin && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">
            Demo accounts (from seed data)
          </p>
          <div className="mt-2 grid gap-1.5">
            <button
              type="button"
              onClick={() => fillDemo("admin@docintel.local", "Admin12345!")}
              className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[12px] text-ink-600 transition-colors hover:border-brand-300 hover:text-ink-900"
            >
              <span>Administrator · admin@docintel.local</span>
              <span className="text-[10.5px] text-brand-600">Use</span>
            </button>
            <button
              type="button"
              onClick={() => fillDemo("alex@docintel.local", "Member12345!")}
              className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[12px] text-ink-600 transition-colors hover:border-brand-300 hover:text-ink-900"
            >
              <span>Member · alex@docintel.local</span>
              <span className="text-[10.5px] text-brand-600">Use</span>
            </button>
          </div>
        </div>
      )}

      <p className="text-center text-[12.5px] text-ink-500">
        {isLogin ? (
          <>
            New here?{" "}
            <Link href="/signup" className="font-medium text-brand-600 hover:text-brand-700">
              Create a workspace
            </Link>
          </>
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
