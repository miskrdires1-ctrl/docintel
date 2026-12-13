"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send, Sparkles } from "lucide-react";
import type { ActivityItem, DocDetail, QuestionItem } from "@/lib/types";
import { orderedFieldEntries } from "@/lib/constants";
import { cn, timeAgo } from "@/lib/utils";
import { ACTIVITY_META, describeActivity } from "@/components/activity-meta";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "chat", label: "Ask AI" },
  { key: "history", label: "History" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const SUGGESTIONS = [
  "What is the total amount?",
  "Who are the parties involved?",
  "What are the payment terms?",
];

export function DetailTabs({
  doc,
  questions,
  activities,
}: {
  doc: DocDetail;
  questions: QuestionItem[];
  activities: ActivityItem[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("overview");
  const [messages, setMessages] = useState<QuestionItem[]>(questions);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const fields = orderedFieldEntries(doc.fields);
  const ready = doc.status === "ready";

  useEffect(() => {
    if (tab !== "chat") return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, tab, sending]);

  useEffect(() => {
    setMessages(questions);
  }, [questions]);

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
      setError(
        askError instanceof Error ? askError.message : "Could not answer the question."
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-1 border-b border-slate-100 bg-slate-50/50 px-3 py-2">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] transition-colors",
              tab === item.key
                ? "bg-brand-50 font-medium text-brand-700"
                : "text-ink-500 hover:bg-slate-100 hover:text-ink-800"
            )}
          >
            {item.label}
            {item.key === "chat" && messages.length > 0 && (
              <span className="text-[10.5px] text-ink-400">{messages.length}</span>
            )}
            {item.key === "history" && activities.length > 0 && (
              <span className="text-[10.5px] text-ink-400">{activities.length}</span>
            )}
          </button>
        ))}
      </div>

      <div className="p-5">
        {tab === "overview" && (
          <div className="space-y-6">
            <section>
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                <Sparkles size={13} /> AI summary
              </h3>
              <div className="mt-2 rounded-lg border border-brand-100 bg-brand-50/50 px-4 py-3.5 text-[13.5px] leading-relaxed text-ink-700">
                {doc.summary ??
                  (doc.status === "processing"
                    ? "The summary will appear as soon as processing finishes."
                    : "No summary was generated for this document.")}
              </div>
            </section>

            <section>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                Extracted fields
              </h3>
              {fields.length ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {fields.map((field) => (
                    <div
                      key={field.key}
                      className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2"
                    >
                      <p className="text-[10.5px] uppercase tracking-wide text-ink-400">
                        {field.label}
                      </p>
                      <p className="mt-0.5 break-words text-[12.5px] font-medium text-ink-800">
                        {field.value}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-[12.5px] text-ink-400">
                  {doc.status === "processing"
                    ? "Fields are being extracted…"
                    : "No structured fields were detected in this document."}
                </p>
              )}
            </section>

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
                    Answers are grounded in the extracted text — totals, dates, parties and terms.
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
                        <p className="mt-1.5 text-[10.5px] text-ink-400">
                          {message.provider === "openai" ? "LLM" : "Mock AI"} ·{" "}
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
