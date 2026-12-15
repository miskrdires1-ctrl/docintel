import { redirect } from "next/navigation";
import { getCurrentUser, seesAllDocuments } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { SearchClient } from "@/components/search-client";

export const metadata = { title: "Search" };

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { q } = await searchParams;

  return (
    <div>
      <PageHeader
        title="Search"
        description="Full-text search across the documents in your workspace."
      />
      <SearchClient initialQuery={q ?? ""} isAdmin={seesAllDocuments(user)} />
    </div>
  );
}
