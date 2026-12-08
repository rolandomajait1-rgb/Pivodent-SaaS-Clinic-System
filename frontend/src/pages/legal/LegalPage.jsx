import { useEffect } from 'react';
import assets from '../../assets';

const LAST_UPDATED = 'April 2026';
const CONTACT_EMAIL = 'contact@pivodent.ph';

export default function LegalPage({
  type = 'privacy',
  onBack,
  onSwitchType,
}) {
  const isPrivacy = type === 'privacy';

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    const prevTitle = document.title;
    document.title = isPrivacy
      ? 'Privacy Policy — Pivodent'
      : 'Terms of Service — Pivodent';
    return () => {
      document.title = prevTitle;
    };
  }, [isPrivacy]);

  return (
    <div
      className="min-h-screen bg-[#f5faf9] text-[#102f2e] antialiased flex flex-col"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* Top Navigation */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-[#dfeae8]">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && onBack) {
                e.preventDefault();
                onBack();
              }
            }}
            className="inline-flex items-center gap-2.5 group"
          >
            <img
              src={assets.pivodentLogo}
              alt="Pivodent"
              className="h-8 w-auto object-contain transition-transform group-hover:scale-[1.02]"
            />
          </a>

          <div className="flex items-center gap-2 sm:gap-3">
            <a
              href="/privacy-policy"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && onSwitchType) {
                  e.preventDefault();
                  onSwitchType('privacy');
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                isPrivacy
                  ? 'bg-[#e6f5f2] text-[#004e47]'
                  : 'text-[#55716e] hover:text-[#102f2e] hover:bg-[#eef6f5]'
              }`}
            >
              Privacy Policy
            </a>
            <a
              href="/terms-of-service"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && onSwitchType) {
                  e.preventDefault();
                  onSwitchType('terms');
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                !isPrivacy
                  ? 'bg-[#e6f5f2] text-[#004e47]'
                  : 'text-[#55716e] hover:text-[#102f2e] hover:bg-[#eef6f5]'
              }`}
            >
              Terms of Service
            </a>
            <a
              href="/"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && onBack) {
                  e.preventDefault();
                  onBack();
                }
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#004e47] hover:bg-[#003b36] text-white text-[13px] font-semibold transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Back to Home</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Document */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-10 sm:py-14">
        <div className="bg-white border border-[#dfeae8] rounded-2xl shadow-[0_8px_30px_rgba(16,47,46,0.05)] p-6 sm:p-10 md:p-12">
          <div className="pb-6 mb-8 border-b border-[#e9f1f0]">
            <span className="inline-block text-[11px] font-bold uppercase tracking-[0.14em] text-[#1a8a7a] bg-[#eef8f7] border border-[#cde2df] px-3 py-1 rounded-full mb-3">
              Pivodent Legal
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#102f2e] tracking-tight">
              {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
            </h1>
            <p className="mt-2 text-sm text-[#5c7876]">
              Last updated: {LAST_UPDATED} · Applies to Pivodent Dental Practice Management SaaS
            </p>
          </div>

          {isPrivacy ? <PrivacyContent /> : <TermsContent />}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#dfeae8] bg-white py-6">
        <div className="max-w-4xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#607a77]">
          <p>© {new Date().getFullYear()} Pivodent. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <a
              href="/privacy-policy"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && onSwitchType) {
                  e.preventDefault();
                  onSwitchType('privacy');
                }
              }}
              className="hover:text-[#004e47] transition-colors"
            >
              Privacy Policy
            </a>
            <a
              href="/terms-of-service"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && onSwitchType) {
                  e.preventDefault();
                  onSwitchType('terms');
                }
              }}
              className="hover:text-[#004e47] transition-colors"
            >
              Terms of Service
            </a>
            <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-[#004e47] transition-colors">
              {CONTACT_EMAIL}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="mb-7 last:mb-0">
      <h2 className="text-[17px] font-bold text-[#004e47] mb-2.5">{title}</h2>
      <div className="space-y-2.5 text-[14.5px] leading-[1.7] text-[#315451]">
        {children}
      </div>
    </section>
  );
}

function PrivacyContent() {
  return (
    <>
      <Section title="1. Overview">
        <p>
          Pivodent (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) provides a multi-tenant dental clinic management
          platform offering appointment scheduling, patient electronic health records (EHR), digital prescriptions,
          email notifications, and optional Facebook Messenger booking automation. This Privacy Policy explains how we
          collect, use, store, and protect information when dental clinics, clinic staff, and patients interact with
          Pivodent.
        </p>
      </Section>

      <Section title="2. Information We Collect">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Clinic &amp; Staff Account Data:</strong> Clinic name, address, contact details, staff names, email
            addresses, roles, and authentication credentials used to access the Pivodent workspace.
          </li>
          <li>
            <strong>Google Sign-In Information:</strong> When you choose to sign in with Google, we receive your basic
            Google profile information (name, email address, Google account identifier, and profile picture URL) solely
            to authenticate your Pivodent account and verify your email address. We do not access your Gmail messages,
            Google Drive files, contacts, or other Google services.
          </li>
          <li>
            <strong>Patient &amp; Appointment Data:</strong> Information entered by clinics or submitted by patients via
            booking forms or connected Facebook Messenger Pages, such as full name, phone number, email address,
            appointment schedule, treatment notes, odontogram records, and prescriptions.
          </li>
          <li>
            <strong>Technical &amp; Security Logs:</strong> IP address, browser metadata, and audit logs used to prevent
            unauthorized access, enforce rate limits, and maintain platform reliability.
          </li>
        </ul>
      </Section>

      <Section title="3. How We Use Information">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>To authenticate clinic owners, dentists, and staff members and provide role-based workspace access.</li>
          <li>To schedule, confirm, reschedule, and remind patients about dental appointments via email or Messenger.</li>
          <li>To send transactional emails such as account verification, staff invitations, and password resets.</li>
          <li>To maintain isolated per-clinic records, generate clinic analytics, and ensure service security.</li>
        </ul>
        <p>
          We do <strong>not</strong> sell, rent, or trade personal data or Google user data to third parties for
          advertising or marketing purposes.
        </p>
      </Section>

      <Section title="4. Data Isolation, Security &amp; Retention">
        <p>
          Each clinic workspace is logically isolated so that patient records, staff accounts, and communications are
          accessible only to authorized users of that clinic. We protect data in transit using HTTPS/TLS encryption and
          secure sensitive integration tokens and passwords using strong cryptographic hashing and encryption.
        </p>
        <p>
          We retain data for as long as a clinic account remains active or as needed to comply with healthcare record
          keeping and legal obligations. Clinics may export or request deletion of their workspace data at any time.
        </p>
      </Section>

      <Section title="5. Third-Party Services">
        <p>
          Pivodent integrates with trusted infrastructure and communication providers strictly to operate the service,
          including Google Identity Services (optional Sign-In), Meta Messenger API (optional clinic booking chatbot),
          and transactional email delivery providers. Each integration is used solely to deliver the features enabled by
          the clinic.
        </p>
      </Section>

      <Section title="6. Your Privacy Rights">
        <p>
          In accordance with applicable data protection laws, including the Philippine Data Privacy Act of 2012 (Republic
          Act No. 10173), users and patients have the right to access, correct, or request deletion of their personal
          data. Patients seeking updates to their dental records should contact their dental clinic directly; clinic
          administrators may contact us for workspace-level requests.
        </p>
      </Section>

      <Section title="7. Contact Us">
        <p>
          If you have questions about this Privacy Policy or wish to submit a data privacy request, please contact us at{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#006a61] font-semibold underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </Section>
    </>
  );
}

function TermsContent() {
  return (
    <>
      <Section title="1. Acceptance of Terms">
        <p>
          By registering for, accessing, or using Pivodent (&quot;the Service&quot;), you agree to be bound by these
          Terms of Service. If you are using the Service on behalf of a dental clinic or healthcare organization, you
          represent that you have authority to bind that organization to these terms.
        </p>
      </Section>

      <Section title="2. Description of Service">
        <p>
          Pivodent is a cloud-based dental practice management software platform providing appointment scheduling,
          patient records management, staff access control, reporting, email notifications, and optional social
          messaging integrations.
        </p>
      </Section>

      <Section title="3. Accounts &amp; Security">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>You must provide accurate clinic and contact information during registration and keep it up to date.</li>
          <li>
            Clinic owners are responsible for managing staff roles, deactivating former staff accounts, and safeguarding
            login credentials (including Google Sign-In access).
          </li>
          <li>
            You must notify us promptly at{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#006a61] font-semibold underline">
              {CONTACT_EMAIL}
            </a>{' '}
            if you suspect unauthorized access to your workspace.
          </li>
        </ul>
      </Section>

      <Section title="4. Clinic Data &amp; Healthcare Compliance">
        <p>
          Your clinic retains full ownership of all patient records, clinical notes, prescriptions, and appointment data
          entered into Pivodent. You are responsible for obtaining any required patient consents and ensuring your
          clinic&apos;s use of the Service complies with applicable healthcare regulations and the Philippine Data
          Privacy Act of 2012 (RA 10173).
        </p>
      </Section>

      <Section title="5. Trials, Subscriptions &amp; Availability">
        <p>
          New clinics may receive a free trial period to evaluate the platform. Continued access after the trial requires
          an active subscription plan. We strive to maintain reliable availability, though occasional maintenance or
          third-party service interruptions may occur.
        </p>
      </Section>

      <Section title="6. Acceptable Use">
        <p>
          You agree not to misuse the Service, attempt to bypass tenant isolation or security controls, transmit spam or
          malicious code, or use the platform for any unlawful activity. We reserve the right to suspend accounts that
          violate these terms or threaten platform security.
        </p>
      </Section>

      <Section title="7. Third-Party Integrations">
        <p>
          Optional integrations such as Google Sign-In, Facebook Messenger, and custom SMTP servers are subject to the
          respective third-party provider&apos;s terms and policies. Pivodent is not responsible for outages or policy
          changes made by third-party providers.
        </p>
      </Section>

      <Section title="8. Limitation of Liability">
        <p>
          Pivodent is a practice management tool and does not provide medical or dental advice. To the maximum extent
          permitted by law, Pivodent is provided &quot;as is&quot; and shall not be liable for indirect, incidental, or
          consequential damages arising from your use of the Service.
        </p>
      </Section>

      <Section title="9. Contact">
        <p>
          Questions regarding these Terms of Service may be directed to{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#006a61] font-semibold underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </Section>
    </>
  );
}
