import { Bug, Mail } from "lucide-react";
import { LegalLayout } from "@/components/legal-layout";
import { contactEmail } from "@/lib/signup-policy";

export const metadata = { title: "Contact" };

const ISSUES_URL = "https://github.com/miskrdires12/docintel/issues";

export default function ContactPage() {
  const email = contactEmail();

  return (
    <LegalLayout title="Contact & support">
      <p>
        Need access to a workspace, want to report a bug, or have a privacy request? Reach the
        operator through one of the channels below.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {email && (
          <a
            href={`mailto:${email}`}
            className="card flex items-start gap-3 p-4 transition-shadow hover:shadow-md"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <Mail size={17} />
            </span>
            <span>
              <span className="block text-[13.5px] font-semibold text-ink-900">Email support</span>
              <span className="mt-0.5 block break-all text-[12.5px] text-ink-500">{email}</span>
            </span>
          </a>
        )}
        <a
          href={ISSUES_URL}
          target="_blank"
          rel="noreferrer"
          className="card flex items-start gap-3 p-4 transition-shadow hover:shadow-md"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <Bug size={17} />
          </span>
          <span>
            <span className="block text-[13.5px] font-semibold text-ink-900">
              Bugs & feature requests
            </span>
            <span className="mt-0.5 block text-[12.5px] text-ink-500">
              Open an issue on the project repository
            </span>
          </span>
        </a>
      </div>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">Common requests</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            <strong className="font-medium text-ink-800">Workspace access:</strong> sign-up may be
            closed or invite-only. Contact the operator with the email address you want enabled.
          </li>
          <li>
            <strong className="font-medium text-ink-800">Account or data deletion:</strong> you can
            delete documents yourself from the workspace; ask the operator to remove an account
            entirely.
          </li>
          <li>
            <strong className="font-medium text-ink-800">Security reports:</strong> please report
            vulnerabilities privately rather than in a public issue.
          </li>
        </ul>
      </section>

      <p className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-[12.5px] text-ink-500">
        DocIntel is self-hostable. The public demo on this site is a read-only workspace with
        seeded sample documents. See also the{" "}
        <a href="/privacy" className="font-medium text-brand-600 hover:text-brand-700">
          privacy policy
        </a>{" "}
        and{" "}
        <a href="/terms" className="font-medium text-brand-600 hover:text-brand-700">
          terms of service
        </a>
        .
      </p>
    </LegalLayout>
  );
}
