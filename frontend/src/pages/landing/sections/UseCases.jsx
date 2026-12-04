import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Section, Container, Heading, FadeIn } from '../../../design-system';
import UnifiedBackground from './UnifiedBackground.jsx';
import assets from '../../../assets';

const ALL_SCREENS = [
  {
    id: 'dashboard',
    url: 'pivodent.ph/dashboard',
    tag: 'Clinic Overview',
    title: 'Clinic Overview Dashboard',
    description: 'Track daily bookings, clinic revenue, pending approvals, and role-specific priorities in one view.',
    image: assets.heroDashboard,
  },
  {
    id: 'appointments',
    url: 'pivodent.ph/appointments',
    tag: 'Scheduler & Queue',
    title: 'Appointments & Live Queue',
    description: 'Manage chair slots, approve Messenger booking requests, and track arriving walk-in patients.',
    image: assets.heroAppointments,
  },
  {
    id: 'patients',
    url: 'pivodent.ph/patients',
    tag: 'Patient EHR & e-Rx',
    title: 'Digital Patient Records',
    description: 'Centralize patient intake, dentist-only SOAP notes, treatment logs, and printable prescriptions.',
    image: assets.heroPatients,
  },
  {
    id: 'reports',
    url: 'pivodent.ph/reports',
    tag: 'Reports & Analytics',
    title: 'Clinic Reports & Exports',
    description: 'Review completed procedures, no-show metrics, and revenue breakdowns with clean CSV exports.',
    image: assets.heroReports,
  },
  {
    id: 'staff',
    url: 'pivodent.ph/access-control',
    tag: '4-Role Access',
    title: 'Team & Access Control',
    description: 'Invite Owners, Admins, Dentists, and Assistants with server-enforced clinical and billing boundaries.',
    image: assets.heroStaffUsers,
  },
  {
    id: 'inbox',
    url: 'pivodent.ph/inbox',
    tag: 'Unified Inbox',
    title: 'Messenger & Email Inbox',
    description: 'Reply to patients live, take over chatbot conversations, and manage forwarded booking requests.',
    image: assets.heroMessengerInbox,
  },
  {
    id: 'settings',
    url: 'pivodent.ph/settings',
    tag: 'Clinic Setup',
    title: 'Clinic Profile & Settings',
    description: 'Configure clinic branding, Messenger & SMTP channels, operating hours, and dental services.',
    image: assets.heroClinicSettings,
  },
];

// Row 1 scrolls left; Row 2 scrolls right — seamless looping across all 7 workspace screens
const ROW_1_INDICES = [0, 5, 1, 2];
const ROW_2_INDICES = [3, 4, 6, 0];

function MarqueeCard({ screen, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="w-[420px] sm:w-[500px] lg:w-[560px] p-[1.5px] rounded-[24px] bg-linear-to-br from-slate-200/90 to-slate-300/70 hover:from-primary/60 hover:to-teal-400/70 shadow-[0_12px_32px_rgba(0,40,36,0.06)] hover:shadow-[0_22px_50px_rgba(0,78,71,0.16)] shrink-0 transform hover:-translate-y-2 transition-all duration-300 cursor-pointer flex flex-col group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="w-full bg-white rounded-[22.5px] overflow-hidden flex flex-col">
        {/* macOS Browser Top Chrome */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-linear-to-b from-slate-50 to-slate-100 border-b border-slate-200/70 shrink-0 select-none">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-400/90" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/90" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/90" />
          </div>
          <div className="bg-white/90 text-slate-500 text-[10px] font-semibold px-3.5 py-0.5 rounded-full border border-slate-200/80 flex-1 min-w-0 max-w-[190px] sm:max-w-[220px] flex items-center justify-center gap-1.5">
            <span className="material-symbols-outlined text-[10px] text-slate-400 shrink-0">lock</span>
            <span className="truncate">{screen.url}</span>
          </div>
          <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400 shrink-0">
            {screen.tag}
          </span>
        </div>

        {/* Screenshot Viewport */}
        <div className="w-full aspect-[1024/464] overflow-hidden bg-white relative">
          <img
            src={screen.image}
            alt={screen.title}
            className="w-full h-full object-contain select-none transition-transform duration-500 group-hover:scale-[1.02]"
          />
          <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#061c1a]/80 backdrop-blur-xs text-white text-[10px] font-bold shadow-sm">
              <span className="material-symbols-outlined text-[13px]">zoom_in</span>
              Preview
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}

export default function UseCases() {
  const [selectedIndex, setSelectedIndex] = useState(null);

  useEffect(() => {
    if (selectedIndex === null) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedIndex(null);
      else if (e.key === 'ArrowRight') {
        setSelectedIndex((prev) => (prev + 1) % ALL_SCREENS.length);
      } else if (e.key === 'ArrowLeft') {
        setSelectedIndex((prev) => (prev - 1 + ALL_SCREENS.length) % ALL_SCREENS.length);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedIndex]);

  const activeScreen = selectedIndex !== null ? ALL_SCREENS[selectedIndex] : null;

  return (
    <>
      <Section id="showcase" variant="warm" className="py-20 md:py-28 border-y border-outline-variant/25 section-accent-line relative overflow-hidden">
        <UnifiedBackground />

        <Container>
          {/* Section Header */}
          <FadeIn className="text-center mb-12 max-w-2xl mx-auto">
            <Heading level={2} className="mb-4 text-slate-900">
              Solo Practice or Group Clinic?
              <span className="block pb-1.5 text-transparent bg-clip-text bg-linear-to-r from-[#004E47] via-teal-600 to-emerald-500">
                Built for Your Daily Workflow.
              </span>
            </Heading>
            <p className="text-[17px] text-slate-600 leading-relaxed font-medium">
              Explore the actual Pivodent workspace across every module. Hover to pause or click any screen to inspect it up close.
            </p>
          </FadeIn>

          {/* Contained Dual-Row Continuous Infinite Marquee with soft white/mint edge fades */}
          <div className="relative w-full overflow-hidden py-10 select-none">
            {/* Soft white & mint fade gradients on left & right borders */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-24 sm:w-40 bg-linear-to-r from-[#effcf8] via-[#effcf8]/50 to-transparent z-20" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-24 sm:w-40 bg-linear-to-l from-white via-white/60 to-transparent z-20" />

            <div className="flex flex-col gap-6 sm:gap-8">
              {/* Row 1: Continuous Left Scroll */}
              <div className="animate-marquee">
                {[0, 1].map((copy) => (
                  <div
                    key={`row1-copy-${copy}`}
                    className="flex gap-6 sm:gap-7 pr-6 sm:pr-7 shrink-0"
                    aria-hidden={copy === 1}
                  >
                    {ROW_1_INDICES.map((screenIdx, i) => (
                      <MarqueeCard
                        key={`r1-${copy}-${i}`}
                        screen={ALL_SCREENS[screenIdx]}
                        onSelect={() => setSelectedIndex(screenIdx)}
                      />
                    ))}
                  </div>
                ))}
              </div>

              {/* Row 2: Continuous Right Scroll (Reverse) */}
              <div className="animate-marquee-reverse">
                {[0, 1].map((copy) => (
                  <div
                    key={`row2-copy-${copy}`}
                    className="flex gap-6 sm:gap-7 pr-6 sm:pr-7 shrink-0"
                    aria-hidden={copy === 1}
                  >
                    {ROW_2_INDICES.map((screenIdx, i) => (
                      <MarqueeCard
                        key={`r2-${copy}-${i}`}
                        screen={ALL_SCREENS[screenIdx]}
                        onSelect={() => setSelectedIndex(screenIdx)}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Container>
      </Section>

      {/* Lightbox Preview Modal */}
      <AnimatePresence>
        {activeScreen && (
          <div
            className="fixed inset-0 z-[100] bg-[#061c1a]/75 backdrop-blur-[4px] flex items-center justify-center p-4 sm:p-6"
            onClick={() => setSelectedIndex(null)}
            role="dialog"
            aria-modal="true"
            aria-label={activeScreen.title}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-slate-200 rounded-[22px] shadow-2xl w-full max-w-[1040px] overflow-hidden flex flex-col max-h-[92vh]"
            >
              {/* Modal Top Bar */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5 bg-slate-50 border-b border-slate-200/80 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-400/90" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400/90" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/90" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-extrabold text-slate-900 truncate">
                      {activeScreen.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">{activeScreen.url}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedIndex((prev) => (prev - 1 + ALL_SCREENS.length) % ALL_SCREENS.length)}
                    className="size-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
                    aria-label="Previous screen"
                  >
                    <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                  </button>
                  <span className="text-[11px] font-bold text-slate-500 px-1.5">
                    {selectedIndex + 1} / {ALL_SCREENS.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIndex((prev) => (prev + 1) % ALL_SCREENS.length)}
                    className="size-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
                    aria-label="Next screen"
                  >
                    <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIndex(null)}
                    className="size-8 ml-1 rounded-lg hover:bg-slate-200/70 flex items-center justify-center text-slate-600 cursor-pointer"
                    aria-label="Close preview"
                  >
                    <span className="material-symbols-outlined text-[20px]">close</span>
                  </button>
                </div>
              </div>

              {/* Full Screenshot */}
              <div className="bg-slate-100 overflow-auto flex-1 flex items-center justify-center p-2 sm:p-4">
                <img
                  src={activeScreen.image}
                  alt={activeScreen.title}
                  className="w-full h-auto rounded-xl border border-slate-200/80 shadow-sm block"
                />
              </div>

              {/* Caption */}
              <div className="px-5 py-3 bg-white border-t border-slate-100 flex items-center justify-between gap-4 shrink-0">
                <p className="text-[14px] text-slate-600 font-medium">{activeScreen.description}</p>
                <span className="hidden sm:inline-block text-[10.5px] font-bold text-slate-400 shrink-0">
                  Use ← → keys or Esc
                </span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
