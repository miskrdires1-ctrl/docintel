"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { DOC_TYPES, FIELD_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface TemplateField {
  name: string;
  label?: string;
  required?: boolean;
}

type TemplateMap = Record<string, TemplateField[]>;

const TYPE_LABELS: Record<string, string> = {
  invoice: "Invoice",
  contract: "Contract",
  receipt: "Receipt",
  statement: "Statement",
  report: "Report",
  other: "Other",
};

function emptyMap(): TemplateMap {
  return Object.fromEntries(DOC_TYPES.map((type) => [type, [] as TemplateField[]]));
}

export function TemplatesEditor() {
  const [templates, setTemplates] = useState<TemplateMap>(emptyMap);
  const [activeType, setActiveType] = useState<string>("invoice");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [dirty, setDirty] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    fetch("/api/templates")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { templates?: TemplateMap } | null) => {
        if (cancelled) return;
        if (data?.templates) {
          setTemplates({ ...emptyMap(), ...data.templates });
        }
      })
      .catch(() => {
        if (!cancelled) setMessage({ kind: "error", text: "Could not load templates." });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fields = templates[activeType] ?? [];

  function setFields(next: TemplateField[]) {
    setTemplates((prev) => ({ ...prev, [activeType]: next }));
    setDirty((prev) => ({ ...prev, [activeType]: true }));
    setMessage(null);
  }

  function addField() {
    setFields([...fields, { name: "", label: "", required: false }]);
  }

  function updateField(index: number, patch: Partial<TemplateField>) {
    setFields(fields.map((field, i) => (i === index ? { ...field, ...patch } : field)));
  }

  function removeField(index: number) {
    setFields(fields.filter((_, i) => i !== index));
  }

  async function save() {
    const cleaned = fields
      .map((field) => ({
        name: field.name.trim(),
        label: (field.label ?? "").trim(),
        required: Boolean(field.required),
      }))
      .filter((field) => field.name.length > 0 || field.label.length > 0);

    for (const field of cleaned) {
      if (!/^[A-Za-z][A-Za-z0-9_ ]{0,40}$/.test(field.name)) {
        setMessage({
          kind: "error",
          text: `“${field.name || "(empty)"}” is not a valid field name. Use letters and numbers, starting with a letter (camelCase works best).`,
        });
        return;
      }
    }
    const keys = cleaned.map((field) => field.name.toLowerCase());
    if (new Set(keys).size !== keys.length) {
      setMessage({ kind: "error", text: "Field names must be unique within a template." });
      return;
    }
    if (cleaned.length > 30) {
      setMessage({ kind: "error", text: "A template can have at most 30 fields." });
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docType: activeType, fields: cleaned }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        fields?: TemplateField[];
      };
      if (!res.ok) {
        setMessage({ kind: "error", text: data.error ?? "Could not save the template." });
        return;
      }
      setTemplates((prev) => ({
        ...prev,
        [activeType]: (data.fields ?? cleaned).map((field) => ({
          name: field.name,
          label: field.label ?? "",
          required: Boolean(field.required),
        })),
      }));
      setDirty((prev) => ({ ...prev, [activeType]: false }));
      setMessage({
        kind: "ok",
        text: `Saved the ${TYPE_LABELS[activeType] ?? activeType} template. New uploads of this type will use it.`,
      });
    } catch {
      setMessage({ kind: "error", text: "Could not reach the server. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-3.5">
        <h2 className="text-[14px] font-semibold text-ink-900">Extraction templates</h2>
        <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">
          Define extra fields per document type. Templates are passed to the AI during extraction;
          required fields that are missing flag the document for review. Built-in fields such as
          vendor, date and total are always extracted.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-100 px-4 py-2.5">
        {DOC_TYPES.map((type) => {
          const count = (templates[type] ?? []).length;
          return (
            <button
              key={type}
              type="button"
              onClick={() => {
                setActiveType(type);
                setMessage(null);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors",
                activeType === type
                  ? "bg-brand-50 font-medium text-brand-700"
                  : "text-ink-500 hover:bg-slate-50 hover:text-ink-800"
              )}
            >
              {TYPE_LABELS[type] ?? type}
              {count > 0 && (
                <span className="rounded-full bg-white/80 px-1.5 text-[10.5px] text-ink-500 ring-1 ring-inset ring-slate-200">
                  {count}
                </span>
              )}
              {dirty[type] && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
            </button>
          );
        })}
      </div>

      <div className="px-5 py-4">
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-[12.5px] text-ink-400">
            <Loader2 size={14} className="animate-spin" /> Loading templates…
          </div>
        ) : fields.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-[12.5px] text-ink-400">
            No custom fields for {TYPE_LABELS[activeType] ?? activeType} documents yet. Built-in
            fields are extracted automatically.
          </p>
        ) : (
          <div className="space-y-2">
            <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] gap-2 px-1 text-[10.5px] font-medium uppercase tracking-wide text-ink-400 sm:grid">
              <span>Field name (key)</span>
              <span>Display label (optional)</span>
              <span className="w-16 text-center">Required</span>
              <span className="w-8" />
            </div>
            {fields.map((field, index) => (
              <div
                key={index}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]"
              >
                <input
                  value={field.name}
                  onChange={(event) => updateField(index, { name: event.target.value })}
                  placeholder="e.g. purchaseOrder"
                  className="input py-1.5 text-[12.5px]"
                  aria-label="Field name"
                />
                <input
                  value={field.label ?? ""}
                  onChange={(event) => updateField(index, { label: event.target.value })}
                  placeholder={`e.g. ${FIELD_LABELS.vendor} number`}
                  className="input py-1.5 text-[12.5px]"
                  aria-label="Display label"
                />
                <label className="flex w-16 cursor-pointer items-center justify-center gap-1.5 text-[11.5px] text-ink-600">
                  <input
                    type="checkbox"
                    checked={Boolean(field.required)}
                    onChange={(event) => updateField(index, { required: event.target.checked })}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-brand-600"
                  />
                  <span className="sm:hidden">Req.</span>
                </label>
                <button
                  type="button"
                  onClick={() => removeField(index)}
                  aria-label="Remove field"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={addField} className="btn-secondary py-1.5 text-[12.5px]">
            <Plus size={13} /> Add field
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || loading}
            className="btn-primary py-1.5 text-[12.5px]"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            Save {TYPE_LABELS[activeType] ?? activeType} template
          </button>
          {message && (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-[12px]",
                message.kind === "ok" ? "text-emerald-700" : "text-red-700"
              )}
            >
              {message.kind === "ok" && <Check size={13} />}
              {message.text}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
