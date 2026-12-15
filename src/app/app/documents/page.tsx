import { redirect } from "next/navigation";
import { getCurrentUser, seesAllDocuments } from "@/lib/auth";
import { listDocuments } from "@/lib/documents";
import { storageKind } from "@/lib/storage";
import { PageHeader } from "@/components/page-header";
import { Uploader } from "@/components/uploader";
import { DocumentsTable } from "@/components/documents-table";

export const metadata = { title: "Documents" };

export default async function DocumentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const isDemo = user.role === "demo";
  const [docs, kind] = await Promise.all([
    listDocuments(user, { limit: 100 }),
    storageKind(),
  ]);

  return (
    <div>
      <PageHeader
        title="Documents"
        description="Upload PDFs and scans, then review extracted data, summaries and answers."
      />
      {!isDemo && <Uploader direct={kind === "r2"} />}
      <div className="mt-6">
        <DocumentsTable
          initialDocs={docs}
          isAdmin={seesAllDocuments(user)}
          readOnly={isDemo}
        />
      </div>
    </div>
  );
}
