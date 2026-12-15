import { redirect } from "next/navigation";
import { ShieldCheck, UserRound } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { RoleSelect } from "@/components/role-select";
import { TemplatesEditor } from "@/components/templates-editor";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Team & access" };

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export default async function TeamPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/app");

  const users = await prisma.user.findMany({
    where: { role: { not: "demo" } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      _count: { select: { documents: true, questions: true } },
    },
  });

  return (
    <div>
      <PageHeader
        title="Team & access"
        description="Control who can see documents and manage the workspace."
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className="card flex items-start gap-3 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <ShieldCheck size={17} />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-ink-900">Administrators</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">
              See every document in the workspace, manage roles and access the full audit history.
            </p>
          </div>
        </div>
        <div className="card flex items-start gap-3 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <UserRound size={17} />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-ink-900">Members</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">
              Upload and query their own documents. Other members&apos; files stay out of view.
            </p>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-ink-900">
            People <span className="ml-1 font-normal text-ink-400">({users.length})</span>
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wide text-ink-400">
                <th className="px-5 py-2.5 font-medium">Person</th>
                <th className="px-3 py-2.5 font-medium">Role</th>
                <th className="px-3 py-2.5 font-medium">Documents</th>
                <th className="px-3 py-2.5 font-medium">Questions</th>
                <th className="px-5 py-2.5 font-medium">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((member) => {
                const isSelf = member.id === user.id;
                return (
                  <tr key={member.id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-semibold text-brand-700">
                          {initials(member.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 text-[13px] font-medium text-ink-900">
                            {member.name}
                            {isSelf && (
                              <span className="chip bg-slate-100 text-slate-500">You</span>
                            )}
                          </p>
                          <p className="truncate text-[11.5px] text-ink-400">{member.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <RoleSelect
                        userId={member.id}
                        role={member.role}
                        disabled={isSelf}
                      />
                    </td>
                    <td className="px-3 py-3 text-ink-600">{member._count.documents}</td>
                    <td className="px-3 py-3 text-ink-600">{member._count.questions}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-ink-500">
                      {formatDate(member.createdAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-4 text-[12px] text-ink-400">
        Teammates create their own account from the sign-up page, then appear here. You cannot
        demote your own account, and at least one administrator must remain.
      </p>

      <div className="mt-6">
        <TemplatesEditor />
      </div>
    </div>
  );
}
