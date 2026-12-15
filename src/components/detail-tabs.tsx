"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  CircleAlert,
  CircleCheck,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Tag as TagIcon,
  TriangleAlert,
  X,
} from "lucide-react";
import type {
  ActivityItem,
  DocDetail,
  DocIssue,
  DocTag,
  FieldMeta,
  QuestionItem,
} from "@/lib/types";
import { orderedFieldEntries } from "@/lib/constants";
import { cn, timeAgo } from "@/lib/utils";
import { ACTIVITY_META, describeActivity } from "@/components/activity-meta";
import { ReviewBadge } from "@/components/badges";

export interface CommentItem {
  id: string;
  body: string;
  createdAt: string;
  userName: string;
}

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "chat", label: "Ask AI" },
  { key: "comments", label: "Comments" },
  { key: "history", label: "History" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const SUGGESTIONS = [
  "What is the total amount?",
  "Who are the parties involved?",
  "What are the payment terms?",
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function formatAmount(value: number | null | undefined) {
  if (value == null) return "—";
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function DetailTabs({
  doc,
  questions,
  activities,
  comments: initialComments,
  duplicate,
  readOnly = false,
}: {
  doc: DocDetail;
  questions: QuestionItem[];
  activities: ActivityItem[];
  comments: CommentItem[];
  duplicate: { id: string; filename: string } | null;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("overview");
  const [messages, setMessages] = useState<QuestionItem[]>(questions);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [summary, setSummary] = useState(doc.summary);
  const [fields, setFields] = useState<Record<string, string>>(doc.fields);
  const [fieldMeta, setFieldMeta] = useState<Record<string, FieldMeta>>(doc.fieldsMeta);
  const [issues, setIssues] = useState<DocIssue[]>(doc.issues);
  const [reviewStatus, setReviewStatus] = useState(doc.reviewStatus);
  const [tags, setTags] = useState<DocTag[]>(doc.tags);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [savingField, setSavingField] = useState<string | null>(null);
  const [addingField, setAddingField] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [savingReview, setSavingReview] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [savingTags, setSavingTags] = useState(false);

  const [comments, setComments] = useState<CommentItem[]>(initialComments);
  const [commentInput, setCommentInput] = useState("");
  const [commenting, setCommenting] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  const entries = orderedFieldEntries(fields);
  const ready = doc.status === "ready";

  useEffect(() => {
    if (tab !== "chat") return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, tab, sending]);

  useEffect(() => {
    setMessages(questions);
  }, [questions]);

  useEffect(() => {
    setSummary(doc.summary);
  }, [doc.summary]);

  useEffect(() => {
    setFields(doc.fields);
    setFieldMeta(doc.fieldsMeta);
    setIssues(doc.issues);
    setReviewStatus(doc.reviewStatus);
    setTags(doc.tags);
  }, [doc.fields, doc.fieldsMeta, doc.issues, doc.reviewStatus, doc.tags]);

  useEffect(() => {
    setComments(initialComments);
  }, [initialComments]);

  async function patchDoc(body: unknown): Promise<boolean> {
    const res = await fetch(`/api/documents/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; document?: DocDetail };
    if (!res.ok || !data.document) {
      setFieldError(data.error ?? "Could not save changes.");
      return false;
    }
    setSummary(data.document.summary);
    setFields(data.document.fields);
    setFieldMeta(data.document.fieldsMeta);
    setIssues(data.document.issues);
    setReviewStatus(data.document.reviewStatus);
    setTags(data.document.tags);
    setFieldError(null);
    router.refresh();
    return true;
  }

  async function saveField(key: string, value: string) {
    setSavingField(key);
    const ok = await patchDoc({ fields: { [key]: value } });
    setSavingField(null);
    if (ok) {
      setEditingKey(null);
      setFieldError(null);
    }
  }

  async function addField() {
    const key = newKey.trim();
    const value = newValue.trim();
    if (!/^[A-Za-z][A-Za-z0-9_ ]{0,40}$/.test(key)) {
      setFieldError("Field names must start with a letter and contain only letters and numbers.");
      return;
    }
    if (!value) {
      setFieldError("Enter a value for the new field.");
      return;
    }
    setSavingField(key);
    const ok = await patchDoc({ fields: { [key]: value } });
    setSavingField(null);
    if (ok) {
      setNewKey("");
      setNewValue("");
      setAddingField(false);
    }
  }

  async function setReview(status: "approved" | "needs_review" | "rejected") {
    setSavingReview(true);
    await patchDoc({ reviewStatus: status });
    setSavingReview(false);
  }

  async function saveTags(nextNames: string[]) {
    setSavingTags(true);
    await patchDoc({ tags: nextNames });
    setSavingTags(false);
  }

  function addTag() {
    const name = tagInput.trim().toLowerCase().replace(/,+$/, "");
    if (!name) return;
    if (tags.some((tag) => tag.name === name)) {
      setTagInput("");
      return;
    }
    setTagInput("");
    void saveTags([...tags.map((tag) => tag.name), name]);
  }

  async function ask(rawQuestion: string) {
    const question = rawQuestion.trim();
    if (!question || sending || !ready) return;

    setSending(true);
    setError(null);
    setInput("");
    const tempId = `temp-${Date.now()}`;
    setMessages((previous) => [
      ...previous,
      {
        id: tempId,
        question,
        answer: "",
        provider: "",
        citations: [],
        createdAt: new Date().toISOString(),
        userName: "You",
      },
    ]);

    try {
      const res = await fetch(`/api/documents/${doc.id}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        question?: QuestionItem;
      };
      if (!res.ok || !data.question) {
        throw new Error(data.error ?? "Could not answer the question.");
      }
      setMessages((previous) =>
        previous.map((message) => (message.id === tempId ? data.question! : message))
      );
      router.refresh();
    } catch (askError) {
      setMessages((previous) => previous.filter((message) => message.id !== tempId));
      setError(askError instanceof Error ? askError.message : "Could not answer the question.");
    } finally {
      setSending(false);
    }
  }

  async function submitComment() {
    const body = commentInput.trim();
    if (!body || commenting) return;
    setCommenting(true);
    setCommentError(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        comment?: CommentItem;
      };
      if (!res.ok || !data.comment) throw new Error(data.error ?? "Could not post the comment.");
      setComments((previous) => [...previous, data.comment!]);
      setCommentInput("");
      router.refresh();
    } catch (commentFailure) {
      setCommentError(
        commentFailure instanceof Error ? commentFailure.message : "Could not post the comment."
      );
    } finally {
      setCommenting(false);
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-100 bg-slate-50/50 px-3 py-2">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] transition-colors",
              tab === item.key
                ? "bg-brand-50 font-medium text-brand-700"
                : "text-ink-500 hover:bg-slate-100 hover:text-ink-800"
            )}
          >
            {item.label}
            {item.key === "chat" && messages.length > 0 && (
              <span className="text-[10.5px] text-ink-400">{messages.length}</span>
            )}
            {item.key === "comments" && comments.length > 0 && (
              <span className="text-[10.5px] text-ink-400">{comments.length}</span>
            )}
            {item.key === "history" && activities.length > 0 && (
              <span className="text-[10.5px] text-ink-400">{activities.length}</span>
            )}
          </button>
        ))}
      </div>

      <div className="p-5">
        {tab === "overview" && (
          <div className="space-y-5">
            {ready && (
              <section className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <ReviewBadge status={reviewStatus} />
                  <span className="text-[11.5px] text-ink-400">Review status</span>
                </div>
                {!readOnly && (
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void setReview("approved")}
                    disabled={savingReview || reviewStatus === "approved"}
                    className={cn(
                      "btn-ghost px-2.5 py-1 text-[12px]",
                      reviewStatus === "approved" && "pointer-events-none opacity-50"
                    )}
                  >
                    <CircleCheck size={14} /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void setReview("needs_review")}
                    disabled={savingReview || reviewStatus === "needs_review"}
                    className={cn(
                      "btn-ghost px-2.5 py-1 text-[12px]",
                      reviewStatus === "needs_review" && "pointer-events-none opacity-50"
                    )}
                  >
                    <TriangleAlert size={14} /> Needs review
                  </button>
                  <button
                    type="button"
                    onClick={() => void setReview("rejected")}
                    disabled={savingReview || reviewStatus === "rejected"}
                    className={cn(
                      "btn-ghost px-2.5 py-1 text-[12px] hover:bg-red-50 hover:text-red-700",
                      reviewStatus === "rejected" && "pointer-events-none opacity-50"
                    )}
                  >
                    <X size={14} /> Reject
                  </button>
                </div>
                )}
              </section>
            )}

            {issues.length > 0 && (
              <section className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-3">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-900">
                  <TriangleAlert size={13} /> {issues.length} validation issue
                  {issues.length === 1 ? "" : "s"} found
                </p>
                <ul className="mt-1.5 space-y-1">
                  {issues.map((issue, index) => (
                    <li
                      key={`${issue.code}-${index}`}
                      className={cn(
                        "flex items-start gap-1.5 text-[12px] leading-relaxed",
                        issue.severity === "error" ? "text-red-700" : "text-amber-800"
                      )}
                    >
                      <CircleAlert size={12} className="mt-0.5 shrink-0" />
                      <span>{issue.message}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {duplicate && (
              <section className="flex items-start gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-3 text-[12.5px] text-indigo-800">
                <CircleAlert size={14} className="mt-0.5 shrink-0" />
                <p>
                  Possible duplicate of{" "}
                  <Link
                    href={`/app/documents/${duplicate.id}`}
                    className="font-medium underline decoration-indigo-300 underline-offset-2 hover:text-indigo-950"
                  >
                    {duplicate.filename}
                  </Link>
                  .
                </p>
              </section>
            )}

            <section>
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                <Sparkles size={13} /> Summary
              </h3>
              <div className="mt-2 rounded-lg border border-brand-100 bg-brand-50/50 px-4 py-3.5 text-[13.5px] leading-relaxed text-ink-700">
                {summary ??
                  (doc.status === "processing"
                    ? "The summary will appear as soon as processing finishes."
                    : "No summary was generated for this document.")}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                  Extracted fields
                </h3>
                {ready && !addingField && !readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingField(true);
                      setFieldError(null);
                    }}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-brand-600 hover:text-brand-700"
                  >
                    <Plus size={13} /> Add field
                  </button>
                )}
              </div>

              {entries.length ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {entries.map((field) => {
                    const meta = fieldMeta[field.key];
                    const editing = editingKey === field.key;
                    const lowConfidence = meta && !meta.verified && meta.confidence < 0.65;
                    return (
                      <div
                        key={field.key}
                        className={cn(
                          "rounded-lg border px-3 py-2",
                          lowConfidence
                            ? "border-amber-200 bg-amber-50/50"
                            : "border-slate-100 bg-slate-50/60"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[10.5px] uppercase tracking-wide text-ink-400">
                            {field.label}
                          </p>
                          <div className="flex shrink-0 items-center gap-1">
                            {meta?.verified ? (
                              <span className="chip bg-emerald-50 text-emerald-700">
                                <ShieldCheck size={10} /> Verified
                              </span>
                            ) : meta ? (
                              <span
                                title={`Source: ${meta.source}`}
                                className={cn(
                                  "chip",
                                  lowConfidence ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-ink-500"
                                )}
                              >
                                {meta.source === "llm" ? "LLM" : "Regex"}{" "}
                                {Math.round(meta.confidence * 100)}%
                              </span>
                            ) : null}
                            {ready && !editing && !readOnly && (
                              <button
                                type="button"
                                title="Edit field"
                                onClick={() => {
                                  setEditingKey(field.key);
                                  setEditValue(field.value);
                                  setFieldError(null);
                                }}
                                className="flex h-5 w-5 items-center justify-center rounded text-ink-400 hover:bg-slate-200/70 hover:text-ink-700"
                              >
                                <Pencil size={11} />
                              </button>
                            )}
                          </div>
                        </div>
                        {editing ? (
                          <form
                            onSubmit={(event) => {
                              event.preventDefault();
                              void saveField(field.key, editValue);
                            }}
                            className="mt-1 flex items-center gap-1.5"
                          >
                            <input
                              autoFocus
                              value={editValue}
                              onChange={(event) => setEditValue(event.target.value)}
                              className="input py-1 text-[12.5px]"
                              placeholder="Clear the value to remove this field"
                            />
                            <button
                              type="submit"
                              disabled={savingField === field.key}
                              title="Save"
                              className="btn-primary px-2 py-1.5"
                            >
                              {savingField === field.key ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <Check size={13} />
                              )}
                            </button>
                            <button
                              type="button"
                              title="Cancel"
                              onClick={() => setEditingKey(null)}
                              className="btn-ghost px-2 py-1.5"
                            >
                              <X size={13} />
                            </button>
                          </form>
                        ) : (
                          <p className="mt-0.5 break-words text-[12.5px] font-medium text-ink-800">
                            {field.value}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-[12.5px] text-ink-400">
                  {doc.status === "processing"
                    ? "Fields are being extracted…"
                    : "No structured fields were detected in this document."}
                </p>
              )}

              {addingField && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void addField();
                  }}
                  className="mt-2 grid gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50/40 p-2.5 sm:grid-cols-[1fr_1.3fr_auto]"
                >
                  <input
                    autoFocus
                    value={newKey}
                    onChange={(event) => setNewKey(event.target.value)}
                    placeholder="Field name (e.g. poNumber)"
                    className="input py-1.5 text-[12.5px]"
                    maxLength={40}
                  />
                  <input
                    value={newValue}
                    onChange={(event) => setNewValue(event.target.value)}
                    placeholder="Value"
                    className="input py-1.5 text-[12.5px]"
                    maxLength={500}
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="submit"
                      disabled={savingField !== null}
                      className="btn-primary px-3 py-1.5 text-[12px]"
                    >
                      {savingField ? <Loader2 size={12} className="animate-spin" /> : "Add"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingField(false)}
                      className="btn-ghost px-2 py-1.5"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </form>
              )}

              {fieldError && (
                <p className="mt-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-[12px] text-red-700">
                  {fieldError}
                </p>
              )}
            </section>

            {ready && doc.lineItems.length > 0 && (
              <section>
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                  Line items
                </h3>
                <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[420px] text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-[10.5px] uppercase tracking-wide text-ink-400">
                        <th className="px-3 py-2 font-medium">Description</th>
                        <th className="px-3 py-2 text-right font-medium">Qty</th>
                        <th className="px-3 py-2 text-right font-medium">Unit price</th>
                        <th className="px-3 py-2 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {doc.lineItems.map((item, index) => (
                        <tr key={`${item.description}-${index}`}>
                          <td className="px-3 py-2 text-ink-800">{item.description}</td>
                          <td className="px-3 py-2 text-right text-ink-600">
                            {item.quantity ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-right text-ink-600">
                            {formatAmount(item.unitPrice)}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-ink-900">
                            {formatAmount(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {ready && (
              <section>
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                  <TagIcon size={12} /> Tags
                </h3>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag.id}
                      className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11.5px] font-medium text-ink-600"
                    >
                      {tag.name}
                      {!readOnly && (
                        <button
                          type="button"
                          title="Remove tag"
                          disabled={savingTags}
                          onClick={() =>
                            void saveTags(tags.filter((item) => item.id !== tag.id).map((item) => item.name))
                          }
                          className="text-ink-400 hover:text-ink-800"
                        >
                          <X size={11} />
                        </button>
                      )}
                    </span>
                  ))}
                  {!readOnly && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      addTag();
                    }}
                    className="inline-flex items-center gap-1"
                  >
                    <input
                      value={tagInput}
                      onChange={(event) => setTagInput(event.target.value)}
                      placeholder="Add tag…"
                      maxLength={30}
                      disabled={savingTags || tags.length >= 12}
                      className="input w-28 py-1 text-[11.5px]"
                    />
                  </form>
                  )}
                </div>
              </section>
            )}

            <details className="overflow-hidden rounded-lg border border-slate-200">
              <summary className="cursor-pointer select-none bg-slate-50/60 px-4 py-2.5 text-[12.5px] font-medium text-ink-700">
                Extracted text
                <span className="ml-1.5 font-normal text-ink-400">
                  · {doc.text.length.toLocaleString()} characters
                </span>
              </summary>
              <div className="max-h-80 overflow-auto border-t border-slate-100 px-4 py-3">
                <pre className="whitespace-pre-wrap font-sans text-[11.5px] leading-relaxed text-ink-600">
                  {doc.text || "No extracted text available."}
                </pre>
              </div>
            </details>
          </div>
        )}

        {tab === "chat" && (
          <div>
            <div
              ref={scrollRef}
              className="max-h-[440px] min-h-[220px] space-y-4 overflow-y-auto pr-1"
            >
              {messages.length === 0 && (
                <div className="flex flex-col items-center px-4 py-10 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <Sparkles size={20} strokeWidth={1.8} />
                  </span>
                  <p className="mt-3 text-[14px] font-medium text-ink-900">
                    Ask anything about this document
                  </p>
                  <p className="mt-1 max-w-sm text-[12.5px] text-ink-500">
                    Answers are grounded in the extracted text and cite the page they came from.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {SUGGESTIONS.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={!ready || sending}
                        onClick={() => void ask(suggestion)}
                        className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[12px] text-ink-600 transition-colors hover:border-brand-300 hover:text-brand-700 disabled:opacity-50"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((message) => (
                <div key={message.id} className="space-y-2">
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-3.5 py-2 text-[13px] leading-relaxed text-white">
                      {message.question}
                    </div>
                  </div>
                  {message.answer ? (
                    <div className="flex justify-start">
                      <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-700">
                        <p className="whitespace-pre-wrap">{message.answer}</p>
                        {message.citations?.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {message.citations.map((citation, index) => (
                              <span
                                key={`${citation.page}-${index}`}
                                title={citation.snippet}
                                className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[10.5px] font-medium text-brand-700 ring-1 ring-inset ring-brand-600/10"
                              >
                                <FileText size={10} /> Page {citation.page}
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="mt-1.5 text-[10.5px] text-ink-400">
                          {message.provider === "openai" ? "LLM" : "Offline analyzer"} ·{" "}
                          {message.userName ?? "System"} · {timeAgo(message.createdAt)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-start">
                      <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-[12.5px] text-ink-400">
                        <Loader2 size={13} className="animate-spin" />
                        Reading the document…
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {error && (
              <p className="mt-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
                {error}
              </p>
            )}

            {ready ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void ask(input);
                }}
                className="mt-4 flex items-end gap-2"
              >
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void ask(input);
                    }
                  }}
                  rows={2}
                  maxLength={500}
                  placeholder="Ask about dates, amounts, parties or terms…"
                  className="input resize-none"
                  disabled={sending}
                />
                <button
                  type="submit"
                  className="btn-primary h-[58px] px-3.5"
                  disabled={sending || !input.trim()}
                  aria-label="Send question"
                >
                  <Send size={16} />
                </button>
              </form>
            ) : (
              <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-3 text-center text-[12.5px] text-ink-400">
                Questions become available once this document finishes processing.
              </p>
            )}
          </div>
        )}

        {tab === "comments" && (
          <div>
            {comments.length ? (
              <ul className="space-y-3">
                {comments.map((comment) => (
                  <li key={comment.id} className="flex gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[10px] font-semibold text-brand-700">
                      {initials(comment.userName)}
                    </span>
                    <div className="min-w-0 flex-1 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
                      <p className="text-[12px] font-medium text-ink-900">
                        {comment.userName}
                        <span className="font-normal text-ink-400"> · {timeAgo(comment.createdAt)}</span>
                      </p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-ink-700">
                        {comment.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-[12.5px] text-ink-400">
                No comments yet. Leave a note for whoever reviews this document.
              </p>
            )}

            {commentError && (
              <p className="mt-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
                {commentError}
              </p>
            )}

            {!readOnly && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submitComment();
              }}
              className="mt-4 flex items-end gap-2"
            >
              <textarea
                value={commentInput}
                onChange={(event) => setCommentInput(event.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Add a note for your team…"
                className="input resize-none"
                disabled={commenting}
              />
              <button
                type="submit"
                className="btn-primary h-[58px] px-3.5"
                disabled={commenting || !commentInput.trim()}
                aria-label="Post comment"
              >
                {commenting ? <Loader2 size={15} className="animate-spin" /> : <Send size={16} />}
              </button>
            </form>
            )}
            {readOnly && (
              <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-3 text-center text-[12.5px] text-ink-400">
                Comments are disabled in the demo workspace.
              </p>
            )}
          </div>
        )}

        {tab === "history" && (
          <div>
            {activities.length ? (
              <ul className="space-y-4">
                {activities.map((activity) => {
                  const meta = ACTIVITY_META[activity.type] ?? {
                    label: activity.type,
                    tint: "bg-slate-100 text-slate-500",
                    Icon: Sparkles,
                  };
                  const detail = describeActivity(activity.type, activity.meta);
                  return (
                    <li key={activity.id} className="flex gap-3">
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${meta.tint}`}
                      >
                        <meta.Icon size={13} />
                      </span>
                      <div className="min-w-0 flex-1 border-b border-slate-50 pb-3">
                        <p className="text-[13px] text-ink-800">
                          <span className="font-medium">{meta.label}</span>
                          {activity.userName && (
                            <span className="text-ink-400"> · {activity.userName}</span>
                          )}
                        </p>
                        {detail && (
                          <p className="mt-0.5 break-words text-[12px] text-ink-500">{detail}</p>
                        )}
                        <p className="mt-0.5 text-[11px] text-ink-400">
                          {timeAgo(activity.createdAt)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-[12.5px] text-ink-400">
                No activity recorded yet.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
