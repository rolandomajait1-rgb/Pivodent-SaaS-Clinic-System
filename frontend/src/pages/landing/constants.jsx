import assets from '../../assets';

// ─────────────────────────────────────────────────────────────────────────────
// ANIMATION VARIANTS
// ─────────────────────────────────────────────────────────────────────────────

export const FADE_UP_VARIANTS = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] }
  }
};

export const STAGGER_CONTAINER_VARIANTS = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.05
    }
  }
};

export const STAGGER_ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// DATA CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────

export const HERO_SLIDES = [
  { src: assets.heroDashboard,      label: 'Dashboard Overview' },
  { src: assets.heroMessengerInbox, label: 'Messenger Inbox' },
  { src: assets.heroAppointments,   label: 'Appointment Calendar' },
  { src: assets.heroPatients,       label: 'Patient Records' },
  { src: assets.heroReports,        label: 'Reports & Analytics' },
  { src: assets.heroStaffUsers,     label: 'Access Control' },
  { src: assets.heroClinicSettings, label: 'Clinic Settings' },
];

export const INTEGRATIONS = [
  {
    name: 'Messenger',
    glow: 'rgba(160,51,255,0.20)',
    icon: (
      <svg className="w-6 h-6 shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 2C6.48 2 2 6.14 2 11.25C2 13.98 3.28 16.38 5.3 18.01V22L9.12 19.9C10.04 20.16 11.01 20.3 12 20.3C17.52 20.3 22 16.16 22 11.05C22 5.94 17.52 2 12 2ZM13.06 13.94L10.56 11.25L5.69 13.94L10.94 8.36L13.44 11.05L18.31 8.36L13.06 13.94Z" fill="url(#messenger-grad)"/>
        <defs>
          <linearGradient id="messenger-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#09f" />
            <stop offset="60%" stopColor="#a033ff" />
            <stop offset="100%" stopColor="#ff5252" />
          </linearGradient>
        </defs>
      </svg>
    ),
  },
  {
    name: 'Custom SMTP Email',
    glow: 'rgba(0,179,227,0.20)',
    icon: (
      <svg className="w-6 h-6 shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="24" height="24" rx="12" fill="#004E47"/>
        <path d="M6 8L12 12L18 8V16H6V8Z" fill="white"/>
        <path d="M12 12L18 8H6L12 12Z" fill="#45C4B0"/>
      </svg>
    ),
  },
];

export const PAIN_POINTS = [
  {
    before: { icon: 'phone_disabled',    text: 'Missed calls and late Messenger replies mean lost patients after hours.' },
    after:  { icon: 'smart_toy',         text: 'Messenger chatbot answers inquiries and books appointments 24/7.' },
  },
  {
    before: { icon: 'event_busy',        text: 'Paper logs, sticky notes, and manual double-bookings every day.' },
    after:  { icon: 'calendar_month',    text: 'Digital calendar with chair scheduling, approval flow, and conflict checks.' },
  },
  {
    before: { icon: 'folder_off',        text: 'Patient records buried in filing cabinets or scattered spreadsheets.' },
    after:  { icon: 'clinical_notes',    text: 'Centralized patient EHR, SOAP treatment notes, and digital e-Rx in seconds.' },
  },
  {
    before: { icon: 'notifications_off', text: 'Forgotten reminders and last-minute no-shows leave chairs empty.' },
    after:  { icon: 'mail',              text: 'Automated email confirmations and reminders sent straight to patients.' },
  },
];

export const PRICING_PLANS = [
  {
    name: 'Starter',
    price: '₱1,499',
    period: '/mo',
    tagline: 'Built for solo dental practices.',
    features: [
      'Up to 100 patient records',
      'Appointment scheduling calendar',
      'Live waiting queue manager',
      'Automated email confirmations',
      'Patient check-in notices',
      'Dashboard KPIs & clinic overview',
      'Services & procedure catalog',
      'In-app notification center',
      'Standard email support',
    ],
    cta: 'Start 14-Day Free Trial',
    highlight: false,
    badge: 'Starter',
  },
  {
    name: 'Professional',
    price: '₱2,499',
    period: '/mo',
    tagline: 'The complete clinic toolkit.',
    features: [
      'Unlimited patient records',
      'EHR, SOAP notes & clinical history',
      'AI Facebook Messenger chatbot (24/7)',
      'Automated email reminders & notices',
      'Customizable email templates',
      'Digital prescription generator (e-Rx)',
      '4-role access (Owner, Admin, Dentist, Assistant)',
      'No-show & cancellation policy rules',
      'Priority email support',
    ],
    cta: 'Start 14-Day Free Trial',
    highlight: true,
    badge: 'Most Popular',
  },
  {
    name: 'Enterprise Clinic',
    price: '₱4,999',
    period: '/mo',
    tagline: 'Multi-dentist clinic operations.',
    features: [
      'Everything in Professional',
      'Multi-chair schedule coordination',
      'Custom chatbot message templates',
      'Custom SMTP server integration',
      'Financial & clinical CSV/PDF exports',
      'Role-based granular permissions',
      'Guided team onboarding',
      'Dedicated support channel',
    ],
    cta: 'Contact Sales',
    highlight: false,
    badge: 'Group Clinic',
  },
];

export const FAQS = [
  {
    q: 'Do I need technical knowledge to set up Pivodent?',
    a: 'No. The guided onboarding setup walks you through your clinic profile, operating hours, services, Facebook Messenger connection, and email settings in minutes.',
  },
  {
    q: 'Does the Facebook chatbot require a developer to set up?',
    a: 'No. Your clinic settings include a step-by-step Facebook integration panel—just connect your Page ID and Access Token with zero coding required.',
  },
  {
    q: 'How does automated patient communication work?',
    a: 'Pivodent sends email confirmations, appointment reminders, and digital prescriptions to patients automatically whenever appointments are booked or updated.',
  },
  {
    q: 'How is my clinic and patient data protected?',
    a: 'Pivodent is built around Philippine Data Privacy Act (RA 10173) principles with strict clinic-level tenant isolation, HTTPS encryption, bcrypt password hashing, and role-based access control.',
  },
  {
    q: 'Can multiple dentists and staff share one Pivodent account?',
    a: 'Yes. You can invite your whole team under one clinic workspace. Our 4-role permission system (Owner, Admin, Dentist, Dental Assistant) ensures each role only sees and edits what they are authorized to handle.',
  },
  {
    q: 'What happens to my data if I cancel?',
    a: 'Your clinic records remain accessible during your grace period and can be exported anytime from the Reports module with no lock-in.',
  },
  {
    q: 'Can I use my own email server (SMTP)?',
    a: 'Yes. You can configure custom SMTP settings (host, port, TLS/SSL, credentials) so patient notifications are sent directly from your clinic’s own email address.',
  },
];

// Helper functions
export const getIntegrationTheme = (name) => {
  switch (name) {
    case 'Messenger': return 'hover:shadow-[0_8px_24px_rgba(160,51,255,0.18)] hover:border-[#a033ff]';
    default: return 'hover:shadow-md hover:border-primary';
  }
};
