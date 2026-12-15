import type { Metadata } from "next";
import "./globals.css";

function siteUrl() {
  if (process.env.APP_URL) return process.env.APP_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

const description =
  "Upload PDFs and scans (up to 20 files, 50 MB each), extract fields and line items with confidence scores and validation flags, review and approve documents, search with page-cited answers, and export CSV, JSON or Excel.";

const title = "DocIntel — AI Document Intelligence";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: title,
    template: "%s · DocIntel",
  },
  description,
  applicationName: "DocIntel",
  openGraph: {
    title,
    description,
    url: "/",
    siteName: "DocIntel",
    type: "website",
    locale: "en_US",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "DocIntel — turn documents into review-ready data",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/og.png"],
  },
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
