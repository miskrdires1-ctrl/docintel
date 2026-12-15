import { LegalLayout } from "@/components/legal-layout";

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalLayout title="Privacy policy" updated="December 15, 2026">
      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">Overview</h2>
        <p className="mt-2">
          DocIntel is a document intelligence workspace. This policy explains what data the
          deployed application collects, where it is stored and how it is removed. Questions about
          this policy can be sent through the{" "}
          <a href="/contact" className="font-medium text-brand-600 hover:text-brand-700">
            contact page
          </a>
          .
        </p>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">Data we store</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            <strong className="font-medium text-ink-800">Account details:</strong> your name, email
            address, role and a bcrypt hash of your password. Passwords are never stored in plain
            text.
          </li>
          <li>
            <strong className="font-medium text-ink-800">Documents and extracted data:</strong> the
            files you upload, extracted text, structured fields, line items, confidence metadata,
            validation issues, summaries, questions, answers, comments, tags and an activity log.
          </li>
          <li>
            <strong className="font-medium text-ink-800">Session cookie:</strong> a single
            httpOnly cookie (<code>docintel_session</code>) keeps you signed in for up to 30 days.
            We do not use advertising or analytics cookies.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">Where data is stored</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            Original uploaded files are stored in a Cloudflare R2 bucket controlled by the
            operator of this deployment.
          </li>
          <li>
            Accounts, document metadata, extracted text and review activity are stored in a
            PostgreSQL database (Neon) controlled by the operator.
          </li>
          <li>The application itself is hosted on Vercel.</li>
        </ul>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">AI processing</h2>
        <p className="mt-2">
          By default, field extraction, summaries, validation and question answering are produced
          by a built-in offline analyzer inside the application; document text is not sent to any
          third-party AI service. If the operator configures an OpenAI-compatible LLM provider
          (via <code>AI_API_KEY</code>, <code>AI_BASE_URL</code> and <code>AI_MODEL</code>), the
          text of documents you process or ask about is sent to that provider to generate the
          result.
        </p>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">Retention and deletion</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            Documents are kept until you or a workspace administrator delete them. Deleting a
            document removes its original file from Cloudflare R2 and removes its database record
            along with its extracted data, questions, comments and activity entries.
          </li>
          <li>
            Documents owned by one member are not visible to other members. Administrators can
            view every document in the workspace.
          </li>
          <li>
            Sessions expire after 30 days and expired sessions are removed automatically. To have
            an account removed, contact the operator.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">Demo workspace</h2>
        <p className="mt-2">
          The public demo opens a shared, read-only workspace with seeded sample documents. Do not
          enter personal or confidential information into the demo. Questions asked in the demo are
          answered on the fly and are not saved.
        </p>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">Security and abuse prevention</h2>
        <p className="mt-2">
          Sign-in, sign-up and demo endpoints apply temporary in-memory rate limits keyed by IP
          address to slow down abuse. Access to documents is enforced on the server for every
          request.
        </p>
      </section>
    </LegalLayout>
  );
}
