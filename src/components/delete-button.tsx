"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";

export function DeleteButton({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    const confirmed = window.confirm(
      "Delete this document? The file, extracted data and question history will be removed. This cannot be undone."
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const res = await fetch(`/api/documents/${documentId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(data.error ?? "Could not delete the document.");
        setBusy(false);
        return;
      }
      router.push("/app/documents");
      router.refresh();
    } catch {
      window.alert("Could not reach the server. Please try again.");
      setBusy(false);
    }
  }

  return (
    <button type="button" className="btn-danger" onClick={remove} disabled={busy}>
      {busy ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
      Delete
    </button>
  );
}
