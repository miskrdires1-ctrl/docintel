import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Clock,
  Eye,
  Files,
  HardDrive,
  MessageSquareText,
  UploadCloud,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { FileTypeIcon, StatusBadge, TypeBadge } from "@/components/badges";
import { ACTIVITY_META, describeActivity } from "@/components/activity-meta";
import { formatBytes, formatDate, timeAgo } from "@/lib/utils";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const docScope = user.role === "admin" ? {} : { ownerId: user.id };
  const activityScope = user.role === "admin" ? {} : { userId: user.id };

  const [total, ready, processing, failed, questions, storage, recentDocs, activity] =
    await Promise.all([
      prisma.document.count({ where: docScope }),
      prisma.document.count({ where: { ...docScope, status: "ready" } }),
      prisma.document.count({ where: { ...docScope, status: "processing" } }),
      prisma.document.count({ where: { ...docScope, status: "failed" } }),
      prisma.question.count({ where: user.role === "admin" ? {} : { userId: user.id } }),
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
    ]);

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

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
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
                      {detail && (
                        <p className="truncate text-[11.5px] text-ink-400">{detail}</p>
                      )}
                      <p className="mt-0.5 text-[10.5px] text-ink-400">{timeAgo(item.createdAt)}</p>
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
