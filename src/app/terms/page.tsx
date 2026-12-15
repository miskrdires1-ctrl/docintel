import { LegalLayout } from "@/components/legal-layout";

export const metadata = { title: "Terms of service" };

export default function TermsPage() {
  return (
    <LegalLayout title="Terms of service" updated="December 15, 2026">
      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">1. Acceptance</h2>
        <p className="mt-2">
          By accessing or using this DocIntel deployment (the &quot;Service&quot;) you agree to
          these terms. If you use the Service on behalf of an organisation, you confirm that you
          are authorised to do so.
        </p>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">2. What the Service does</h2>
        <p className="mt-2">
          The Service extracts text, structured fields, line items and summaries from documents you
          upload, runs validation and duplicate checks, and lets you search, ask questions and
          export the results. Extraction is automated and can be wrong; review confidence scores
          and validation flags before relying on any output.
        </p>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">3. Accounts and access</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            Sign-up may be open, invite-only or closed depending on how the operator configures the
            deployment. Ask an administrator if you need access.
          </li>
          <li>
            Keep your password confidential. You are responsible for activity under your account.
          </li>
          <li>
            The demo workspace is read-only and shared. Do not attempt to bypass its restrictions.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">4. Acceptable use</h2>
        <p className="mt-2">You agree not to:</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>upload unlawful, infringing or malicious content;</li>
          <li>attempt to access documents, accounts or data you are not authorised to access;</li>
          <li>interfere with or overload the Service, or scrape it in bulk; or</li>
          <li>use the Service in violation of any law that applies to you.</li>
        </ul>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">5. Your content</h2>
        <p className="mt-2">
          You keep ownership of the documents and data you upload. You grant the operator only the
          permissions needed to store, process and display that content so the Service can
          function. You are responsible for having the right to upload it.
        </p>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">6. Third-party providers</h2>
        <p className="mt-2">
          The Service relies on infrastructure providers — including Vercel (hosting), Cloudflare
          R2 (file storage) and Neon (PostgreSQL database) — and, if configured by the operator, an
          OpenAI-compatible LLM provider. Their availability and terms apply to their parts of the
          Service.
        </p>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">7. Availability and changes</h2>
        <p className="mt-2">
          The Service is provided as-is and may change, be suspended or be discontinued at any
          time without notice. Features described on the public page may be enabled or disabled by
          the operator.
        </p>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">8. Disclaimer and liability</h2>
        <p className="mt-2">
          To the maximum extent permitted by law, the Service is provided without warranties of
          any kind, and the operator is not liable for indirect, incidental or consequential
          damages, or for decisions made in reliance on automated extraction output.
        </p>
      </section>

      <section>
        <h2 className="text-[16px] font-semibold text-ink-900">9. Contact</h2>
        <p className="mt-2">
          For questions about these terms, use the{" "}
          <a href="/contact" className="font-medium text-brand-600 hover:text-brand-700">
            contact page
          </a>
          .
        </p>
      </section>
    </LegalLayout>
  );
}
