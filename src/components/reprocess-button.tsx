"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

export function ReprocessButton({
  documentId,
  variant = "secondary",
  label = "Reprocess",
}: {
  documentId: string;
  variant?: "secondary" | "primary";
  label?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const res = await fetch(`/api/documents/${documentId}/reprocess`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        window.alert(data.error ?? "Could not start reprocessing.");
        setBusy(false);
        return;
      }
      router.refresh();
      setBusy(false);
    } catch {
      window.alert("Could not reach the server. Please try again.");
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className={cn(variant === "primary" ? "btn-primary" : "btn-secondary")}
      onClick={run}
      disabled={busy}
    >
      {busy ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
      {busy ? "Restarting…" : label}
    </button>
  );
}
