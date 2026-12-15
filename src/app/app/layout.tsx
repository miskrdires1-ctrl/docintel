import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { MobileHeader, Sidebar } from "@/components/sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const shellUser = { name: user.name, email: user.email, role: user.role };
  const isDemo = user.role === "demo";

  return (
    <div className="min-h-screen bg-surface md:flex">
      <Sidebar user={shellUser} />
      <MobileHeader user={shellUser} />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 lg:py-8">
          {isDemo && (
            <div className="mb-4 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2.5 text-[12.5px] leading-relaxed text-brand-800">
              <span className="font-semibold">Demo workspace</span>{" "}
              <span className="text-brand-700/80">
                Read-only: browse, search, ask questions and export freely. Uploads, edits, review
                actions and comments are disabled.
              </span>
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}
