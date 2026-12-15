"use client";

import { useState } from "react";
import { Check, KeyRound, Loader2 } from "lucide-react";

export function PasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    if (newPassword.length < 8) {
      setMessage({ kind: "error", text: "New password must be at least 8 characters." });
      return;
    }
    if (newPassword !== confirm) {
      setMessage({ kind: "error", text: "The new passwords do not match." });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMessage({ kind: "error", text: data.error ?? "Could not change the password." });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
      setMessage({
        kind: "ok",
        text: "Password updated. Your other sessions have been signed out.",
      });
    } catch {
      setMessage({ kind: "error", text: "Could not reach the server. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card overflow-hidden" onSubmit={submit}>
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
        <KeyRound size={15} className="text-ink-400" />
        <h2 className="text-[14px] font-semibold text-ink-900">Change password</h2>
      </div>
      <div className="grid gap-3.5 px-5 py-4 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-medium text-ink-600">
            Current password
          </span>
          <input
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            className="input"
            autoComplete="current-password"
            required
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-medium text-ink-600">New password</span>
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            className="input"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-medium text-ink-600">
            Confirm new password
          </span>
          <input
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            className="input"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-5 py-3">
        <button
          type="submit"
          className="btn-primary"
          disabled={busy || !currentPassword || !newPassword || !confirm}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}
          Update password
        </button>
        {message && (
          <span
            className={`inline-flex items-center gap-1 text-[12.5px] ${
              message.kind === "ok" ? "text-emerald-700" : "text-red-700"
            }`}
          >
            {message.kind === "ok" && <Check size={14} />}
            {message.text}
          </span>
        )}
        <span className="ml-auto text-[11.5px] text-ink-400">
          Use at least 8 characters. Other sessions are signed out on change.
        </span>
      </div>
    </form>
  );
}
