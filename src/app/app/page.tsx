import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Files,
  HardDrive,
  MessageSquareText,
  ShieldAlert,
  TrendingUp,
  UploadCloud,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser, seesAllDocuments } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { FileTypeIcon, ReviewBadge, StatusBadge, TypeBadge } from "@/components/badges";
import { ACTIVITY_META, describeActivity } from "@/components/activity-meta";
import { InsightsBox } from "@/components/insights-box";
import { parseFields } from "@/lib/types";
import { parseDateValue, parseMoney } from "@/lib/validation";
import { formatBytes, formatDate, timeAgo } from "@/lib/utils";

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(0)}`;
  }
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const docScope = seesAllDocuments(user) ? {} : { ownerId: user.id };
  const activityScope = seesAllDocuments(user) ? {} : { userId: user.id };

  const [
    total,
    ready,
    processing,
    failed,
    needsReview,
    duplicates,
    questions,
    storage,
    recentDocs,
    activity,
    readyDocs,
  ] = await Promise.all([
    prisma.document.count({ where: docScope }),
    prisma.document.count({ where: { ...docScope, status: "ready" } }),
    prisma.document.count({ where: { ...docScope, status: "processing" } }),
    prisma.document.count({ where: { ...docScope, status: "failed" } }),
    prisma.document.count({
      where: { ...docScope, status: "ready", reviewStatus: "needs_review" },
    }),
    prisma.document.count({
      where: { ...docScope, status: "ready", duplicateOfId: { not: null } },
    }),
    prisma.question.count({ where: seesAllDocuments(user) ? {} : { userId: user.id } }),
    prisma.document.aggregate({ where: docScope, _sum: { size: true } }),
    prisma.document.findMany({
      where: docScope,
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.activity.findMany({
      where: activityScope,
      orderBy: { createdAt: "desc" },
      take: 8,
      include: {
        user: { select: { name: true } },
        document: { select: { filename: true } },
      },
    }),
    prisma.document.findMany({
      where: { ...docScope, status: "ready" },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: {
        id: true,
        filename: true,
        docType: true,
        fieldsJson: true,
        createdAt: true,
      },
    }),
  ]);

  const parsed = readyDocs.map((doc) => {
    const fields = parseFields(doc.fieldsJson);
    return {
      id: doc.id,
      filename: doc.filename,
      docType: doc.docType,
      fields,
      total: parseMoney(fields.total),
      currency: /^[A-Z]{3}$/.test((fields.currency ?? "").trim().toUpperCase())
        ? (fields.currency ?? "").trim().toUpperCase()
        : "USD",
      date: parseDateValue(fields.date) ?? doc.createdAt,
      dueDate: parseDateValue(fields.dueDate),
    };
  });

  const currencyCounts = new Map<string, number>();
  for (const doc of parsed) {
    if (doc.total == null) continue;
    currencyCounts.set(doc.currency, (currencyCounts.get(doc.currency) ?? 0) + 1);
  }
  const currency =
    Array.from(currencyCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "USD";

  const withTotal = parsed.filter(
    (doc): doc is (typeof parsed)[number] & { total: number } => doc.total != null
  );
  const totalSpend = withTotal.reduce((acc, doc) => acc + doc.total, 0);

  const vendorMap = new Map<string, number>();
  for (const doc of withTotal) {
    const vendor = (doc.fields.vendor ?? "").trim() || "Unspecified";
    vendorMap.set(vendor, (vendorMap.get(vendor) ?? 0) + doc.total);
  }
  const topVendors = Array.from(vendorMap.entries())
    .map(([vendor, amount]) => ({ vendor, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);
  const maxVendor = Math.max(1, ...topVendors.map((row) => row.amount));

  const now = new Date();
  const months: { key: string; label: string; amount: number; count: number }[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    months.push({
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      label: MONTH_SHORT[date.getMonth()],
      amount: 0,
      count: 0,
    });
  }
  for (const doc of withTotal) {
    const key = `${doc.date.getFullYear()}-${String(doc.date.getMonth() + 1).padStart(2, "0")}`;
    const bucket = months.find((month) => month.key === key);
    if (bucket) {
      bucket.amount += doc.total;
      bucket.count += 1;
    }
  }
  const maxMonth = Math.max(1, ...months.map((month) => month.amount));

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const horizon = today + 30 * 24 * 60 * 60 * 1000;
  const dueItems = parsed
    .filter(
      (doc): doc is (typeof parsed)[number] & { dueDate: Date; total: number } =>
        doc.dueDate !== null && doc.total != null
    )
    .map((doc) => {
      const due = doc.dueDate.getTime();
      const status: "overdue" | "soon" | null =
        due < today ? "overdue" : due <= horizon ? "soon" : null;
      return status ? { ...doc, status, due } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.due - b.due);
  const overdue = dueItems.filter((item) => item.status === "overdue");
  const overdueSum = overdue.reduce((acc, item) => acc + item.total, 0);

  const processedOutcome = ready + failed;
  const successRate = processedOutcome ? Math.round((ready / processedOutcome) * 100) : 100;

  const stats = [
    {
      label: "Documents",
      value: String(total),
      hint: `${ready} ready`,
      Icon: Files,
      tint: "bg-brand-50 text-brand-600",
    },
    {
      label: "In pipeline",
      value: String(processing),
      hint: failed ? `${failed} failed` : "processing queue",
      Icon: Clock,
      tint: "bg-amber-50 text-amber-600",
    },
    {
      label: "Questions asked",
      value: String(questions),
      hint: "answered from document text",
      Icon: MessageSquareText,
      tint: "bg-violet-50 text-violet-600",
    },
    {
      label: "Storage used",
      value: formatBytes(storage._sum.size ?? 0),
      hint: "original files",
      Icon: HardDrive,
      tint: "bg-emerald-50 text-emerald-600",
    },
  ];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="A snapshot of your document workspace."
        actions={
          <Link href="/app/documents" className="btn-primary">
            <UploadCloud size={15} /> Upload documents
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="card p-5">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-medium text-ink-500">{stat.label}</p>
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${stat.tint}`}>
                <stat.Icon size={16} strokeWidth={1.9} />
              </span>
            </div>
            <p className="mt-3 text-[26px] font-semibold tracking-tight text-ink-900">
              {stat.value}
            </p>
            <p className="mt-0.5 text-[11.5px] text-ink-400">{stat.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[12.5px] text-ink-500">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 size={14} className="text-emerald-600" />
          Processing success rate{" "}
          <span className="font-semibold text-ink-900">{successRate}%</span>
          <span className="text-ink-400">
            ({ready} ready / {failed} failed)
          </span>
        </span>
        <Link
          href="/app/documents"
          className="inline-flex items-center gap-1.5 transition-colors hover:text-ink-900"
        >
          <ShieldAlert size={14} className="text-amber-500" />
          <span className="font-semibold text-ink-900">{needsReview}</span> need review
        </Link>
        <Link
          href="/app/documents"
          className="inline-flex items-center gap-1.5 transition-colors hover:text-ink-900"
        >
          <Copy size={14} className="text-orange-500" />
          <span className="font-semibold text-ink-900">{duplicates}</span> possible duplicate
          {duplicates === 1 ? "" : "s"}
        </Link>
      </div>

      <div className="mt-4">
        <InsightsBox />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h2 className="flex items-center gap-1.5 text-[14px] font-semibold text-ink-900">
              <Building2 size={15} className="text-ink-400" /> Spend by vendor
            </h2>
            <span className="text-[11.5px] text-ink-400">Total {money(totalSpend, currency)}</span>
          </div>
          {topVendors.length ? (
            <div className="space-y-3 px-5 py-4">
              {topVendors.map((row) => (
                <div key={row.vendor}>
                  <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                    <span className="truncate font-medium text-ink-800">{row.vendor}</span>
                    <span className="shrink-0 tabular-nums text-ink-600">
                      {money(row.amount, currency)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand-500"
                      style={{ width: `${Math.max(4, Math.round((row.amount / maxVendor) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-5 py-10 text-center text-[12.5px] text-ink-400">
              Vendor totals appear once documents with amounts are processed.
            </p>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h2 className="flex items-center gap-1.5 text-[14px] font-semibold text-ink-900">
              <TrendingUp size={15} className="text-ink-400" /> Spend by month
            </h2>
            <span className="text-[11.5px] text-ink-400">Last 6 months</span>
          </div>
          {months.some((month) => month.count > 0) ? (
            <div className="px-5 py-4">
              <div className="flex h-36 items-end gap-2">
                {months.map((month) => (
                  <div key={month.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                    <span className="text-[10px] tabular-nums text-ink-500">
                      {month.amount > 0 ? money(month.amount, currency).replace(/\.\d+$/, "") : ""}
                    </span>
                    <div
                      className="w-full rounded-t-md bg-brand-500/85 transition-all"
                      style={{
                        height: `${Math.max(3, Math.round((month.amount / maxMonth) * 100))}%`,
                      }}
                      title={`${month.count} document${month.count === 1 ? "" : "s"}`}
                    />
                    <span className="text-[10.5px] text-ink-400">{month.label}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="px-5 py-10 text-center text-[12.5px] text-ink-400">
              Monthly spend will appear here as invoices and receipts are processed.
            </p>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h2 className="flex items-center gap-1.5 text-[14px] font-semibold text-ink-900">
              <CalendarClock size={15} className="text-ink-400" /> Invoices due
            </h2>
            {overdue.length > 0 && (
              <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                {overdue.length} overdue · {money(overdueSum, currency)}
              </span>
            )}
          </div>
          {dueItems.length ? (
            <ul className="divide-y divide-slate-100">
              {dueItems.slice(0, 5).map((item) => {
                const days = Math.round(Math.abs(item.due - today) / (24 * 60 * 60 * 1000));
                return (
                  <li key={item.id}>
                    <Link
                      href={`/app/documents/${item.id}`}
                      className="flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-slate-50/70"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-medium text-ink-900">
                          {(item.fields.vendor ?? "").trim() || item.filename}
                        </p>
                        <p className="text-[11px] text-ink-400">
                          {item.status === "overdue"
                            ? `Overdue by ${days === 0 ? "less than a day" : `${days} day${days === 1 ? "" : "s"}`}`
                            : days === 0
                              ? "Due today"
                              : `Due in ${days} day${days === 1 ? "" : "s"}`}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                          item.status === "overdue"
                            ? "bg-red-50 text-red-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {money(item.total, item.currency)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-5 py-10 text-center text-[12.5px] text-ink-400">
              Nothing overdue or due in the next 30 days.
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="card overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-[14px] font-semibold text-ink-900">Recent documents</h2>
            <Link
              href="/app/documents"
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-600 hover:text-brand-700"
            >
              View all <ArrowRight size={13} />
            </Link>
          </div>
          {recentDocs.length ? (
            <ul className="divide-y divide-slate-100">
              {recentDocs.map((doc) => (
                <li key={doc.id}>
                  <Link
                    href={`/app/documents/${doc.id}`}
                    className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50/70"
                  >
                    <FileTypeIcon type={doc.docType} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-ink-900">
                        {doc.filename}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-ink-400">
                        {formatDate(doc.createdAt)} · {formatBytes(doc.size)}
                      </p>
                    </div>
                    <span className="hidden sm:block">
                      <TypeBadge type={doc.docType} />
                    </span>
                    {doc.status === "ready" && doc.reviewStatus !== "approved" && (
                      <span className="hidden md:block">
                        <ReviewBadge status={doc.reviewStatus} />
                      </span>
                    )}
                    <StatusBadge status={doc.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <UploadCloud size={22} strokeWidth={1.8} />
              </span>
              <p className="mt-4 text-[14px] font-medium text-ink-900">No documents yet</p>
              <p className="mt-1 max-w-sm text-[12.5px] text-ink-500">
                Upload a PDF or scanned image to see OCR, summaries and extracted fields here.
              </p>
              <Link href="/app/documents" className="btn-primary mt-5">
                Upload your first document
              </Link>
            </div>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-[14px] font-semibold text-ink-900">Recent activity</h2>
          </div>
          {activity.length ? (
            <ul className="divide-y divide-slate-50">
              {activity.map((item) => {
                const meta = ACTIVITY_META[item.type] ?? {
                  label: item.type,
                  tint: "bg-slate-100 text-slate-500",
                  Icon: Eye,
                };
                const detail = item.document?.filename ?? describeActivity(item.type, item.meta);
                return (
                  <li key={item.id} className="flex gap-3 px-5 py-3">
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${meta.tint}`}
                    >
                      <meta.Icon size={13} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] text-ink-700">
                        <span className="font-medium text-ink-900">
                          {item.user?.name ?? "System"}
                        </span>{" "}
                        {meta.label.toLowerCase()}
                      </p>
                      {detail && <p className="truncate text-[11.5px] text-ink-400">{detail}</p>}
                      <p className="mt-0.5 text-[10.5px] text-ink-400">
                        {timeAgo(item.createdAt)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-5 py-10 text-center text-[12.5px] text-ink-400">
              Activity will appear here as you upload and query documents.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
