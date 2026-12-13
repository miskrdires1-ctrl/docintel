import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { MobileHeader, Sidebar } from "@/components/sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const shellUser = { name: user.name, email: user.email, role: user.role };

  return (
    <div className="min-h-screen bg-surface md:flex">
      <Sidebar user={shellUser} />
      <MobileHeader user={shellUser} />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 lg:py-8">{children}</div>
      </main>
    </div>
  );
}
