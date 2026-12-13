import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "DocIntel — AI Document Intelligence",
    template: "%s · DocIntel",
  },
  description:
    "Upload PDFs and scans, extract structured data, search across every document, and ask questions with AI.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
