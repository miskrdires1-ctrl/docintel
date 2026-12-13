import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { listDocuments } from "@/lib/documents";
import { PageHeader } from "@/components/page-header";
import { Uploader } from "@/components/uploader";
import { DocumentsTable } from "@/components/documents-table";

export const metadata = { title: "Documents" };

export default async function DocumentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const docs = await listDocuments(user, { limit: 100 });

  return (
    <div>
      <PageHeader
        title="Documents"
        description="Upload PDFs and scans, then review extracted data, summaries and answers."
      />
      <Uploader />
      <div className="mt-6">
        <DocumentsTable initialDocs={docs} isAdmin={user.role === "admin"} />
      </div>
    </div>
  );
}
