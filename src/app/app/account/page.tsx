import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, UserRound } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { PasswordForm } from "@/components/password-form";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [profile, documents, questions, activityCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { name: true, email: true, role: true, createdAt: true },
    }),
    prisma.document.count({ where: { ownerId: user.id } }),
    prisma.question.count({ where: { userId: user.id } }),
    prisma.activity.count({ where: { userId: user.id } }),
  ]);
  if (!profile) redirect("/login");

  return (
    <div>
      <PageHeader title="Account" description="Your profile, workspace access and password." />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className="card p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-[15px] font-semibold text-brand-700">
              {profile.name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0]?.toUpperCase())
                .join("")}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold text-ink-900">{profile.name}</p>
              <p className="truncate text-[12px] text-ink-400">{profile.email}</p>
            </div>
          </div>

          <dl className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-[12.5px]">
            <div className="flex items-center justify-between">
              <dt className="text-ink-500">Role</dt>
              <dd>
                <span
                  className={`chip ring-1 ring-inset ${
                    profile.role === "admin"
                      ? "bg-brand-50 text-brand-700 ring-brand-600/15"
                      : "bg-slate-100 text-slate-600 ring-slate-500/15"
                  }`}
                >
                  {profile.role === "admin" ? (
                    <ShieldCheck size={12} />
                  ) : (
                    <UserRound size={12} />
                  )}
                  {profile.role === "admin"
                    ? "Administrator"
                    : profile.role === "demo"
                      ? "Demo visitor"
                      : "Member"}
                </span>
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-ink-500">Joined</dt>
              <dd className="text-ink-800">{formatDate(profile.createdAt)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-ink-500">Documents uploaded</dt>
              <dd className="text-ink-800">{documents}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-ink-500">Questions asked</dt>
              <dd className="text-ink-800">{questions}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-ink-500">Activity entries</dt>
              <dd className="text-ink-800">{activityCount}</dd>
            </div>
          </dl>

          <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-[11.5px] leading-relaxed text-ink-500">
            {profile.role === "admin"
              ? "As an administrator you can see every document, manage roles and edit extraction templates."
              : profile.role === "demo"
                ? "You are exploring the read-only demo workspace. Create an account to upload documents and make changes."
                : "As a member you can upload and query your own documents. Ask an administrator for role changes."}
          </p>
        </div>

        <div>
          {profile.role === "demo" ? (
            <div className="card p-5">
              <h2 className="text-[14px] font-semibold text-ink-900">Read-only demo access</h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-500">
                The demo workspace lets you browse seeded documents, search, ask questions and
                export data. Uploading, editing, reviewing and commenting are disabled so every
                visitor sees the same workspace.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/signup" className="btn-primary">
                  Create an account
                </Link>
                <Link href="/login" className="btn-secondary">
                  Sign in
                </Link>
              </div>
            </div>
          ) : (
            <PasswordForm />
          )}
        </div>
      </div>
    </div>
  );
}
