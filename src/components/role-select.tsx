"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export function RoleSelect({
  userId,
  role,
  disabled,
}: {
  userId: string;
  role: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(role);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(nextRole: string) {
    const previous = value;
    setValue(nextRole);
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role: nextRole }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not update the role.");
      router.refresh();
    } catch (changeError) {
      setValue(previous);
      setError(changeError instanceof Error ? changeError.message : "Could not update the role.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <select
        className="input w-32 py-1 text-[12.5px]"
        value={value}
        disabled={disabled || saving}
        onChange={(event) => void change(event.target.value)}
        title={error ?? undefined}
      >
        <option value="member">Member</option>
        <option value="admin">Administrator</option>
      </select>
      {saving && <Loader2 size={13} className="animate-spin text-ink-400" />}
      {error && <span className="max-w-[140px] truncate text-[11px] text-red-600">{error}</span>}
    </div>
  );
}
