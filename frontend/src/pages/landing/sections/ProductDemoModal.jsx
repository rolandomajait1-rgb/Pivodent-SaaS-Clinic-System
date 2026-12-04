import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import assets from '../../../assets';

const CHAPTER_DURATION_MS = 6000;

const DEMO_CHAPTERS = [
  {
    id: 'dashboard',
    duration: '0:25',
    url: 'pivodent.app/dashboard',
    title: 'Role-Based Dashboards',
    tagline: 'Every role sees only what matters to their shift.',
    image: assets.heroDashboard,
    highlights: [
      'Clinic Owners & Admins track bookings, revenue, and Messenger requests',
      'Dentists get Today’s Schedule, Next Patient, and Weekly Treatments',
      'Dental Assistants run a live 4-stage Queue Board',
    ],
  },
  {
    id: 'appointments',
    duration: '0:25',
    url: 'pivodent.app/appointments',
    title: 'Smart Appointments & Queue',
    tagline: 'Zero double-bookings with real-time slot management.',
    image: assets.heroAppointments,
    highlights: [
      'Approve Messenger & portal bookings in one click',
      'Automatic slot locking and late-arrival re-queueing',
      'Automated appointment reminders via Messenger & Email',
    ],
  },
  {
    id: 'patients',
    duration: '0:25',
    url: 'pivodent.app/patients',
    title: 'Digital Patient Records & EHR',
    tagline: 'Paperless PDA intake forms, SOAP notes, and prescriptions.',
    image: assets.heroPatients,
    highlights: [
      'Complete personal, dental, and medical history in one profile',
      'Dentist-only clinical SOAP notes and printable prescriptions',
      'Encrypted patient health data with full audit trails',
    ],
  },
  {
    id: 'reports',
    duration: '0:20',
    url: 'pivodent.app/reports',
    title: 'Reports & Clinic Analytics',
    tagline: 'Clear operational trends without spreadsheets.',
    image: assets.heroReports,
    highlights: [
      'Track monthly revenue, completion rates, and no-show metrics',
      'See where bookings come from across Messenger and Email',
      'Export and print ready-to-share clinic summaries',
    ],
  },
  {
    id: 'staff',
    duration: '0:25',
    url: 'pivodent.app/access-control',
    title: 'Team & Access Control',
    tagline: 'Invite your entire dental team with strict role security.',
    image: assets.heroStaffUsers,
    highlights: [
      'One-click email invitations with secure password setup',
      'Granular permissions for Owner, Admin, Dentist, and Assistant',
      'Clinical notes, inbox, and billing protected at API level',
    ],
  },
  {
    id: 'inbox',
    duration: '0:20',
    url: 'pivodent.app/inbox',
    title: 'Messenger & Email Inbox',
    tagline: 'Seamless live handoff from chatbot to clinic staff.',
    image: assets.heroMessengerInbox,
    highlights: [
      'View full Messenger conversation history alongside patient info',
      'Jump in to reply manually or resolve forwarded requests',
      'Create or link appointments directly from the chat thread',
    ],
  },
  {
    id: 'settings',
    duration: '0:20',
    url: 'pivodent.app/settings',
    title: 'Clinic Profile & Settings',
    tagline: 'Tailor schedules, channels, and dental services in minutes.',
    image: assets.heroClinicSettings,
    highlights: [
      'Connect your Facebook Page and custom SMTP email sender',
      'Set operating hours, booking rules, and cancellation policies',
      'Manage your clinic’s dental services and pricing list',
    ],
  },
];

export default function ProductDemoModal({ isOpen, onClose, onGetStarted }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);

  const goToChapter = useCallback((index) => {
    const safeIdx = ((index % DEMO_CHAPTERS.length) + DEMO_CHAPTERS.length) % DEMO_CHAPTERS.length;
    setActiveIndex(safeIdx);
    setProgress(0);
  }, []);

  const handleNext = useCallback(() => {
    goToChapter(activeIndex + 1);
  }, [activeIndex, goToChapter]);

  const handlePrev = useCallback(() => {
    goToChapter(activeIndex - 1);
  }, [activeIndex, goToChapter]);

  // Reset when opened
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Keyboard shortcuts (Esc, Left/Right, Space)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') handleNext();
      else if (e.key === 'ArrowLeft') handlePrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, handleNext, handlePrev]);

  // Smooth auto-play timer
  useEffect(() => {
    if (!isOpen || !isPlaying) return undefined;
    const tickMs = 50;
    const stepPct = (tickMs / CHAPTER_DURATION_MS) * 100;
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev + stepPct >= 100) {
          setActiveIndex((idx) => (idx + 1) % DEMO_CHAPTERS.length);
          return 0;
        }
        return prev + stepPct;
      });
    }, tickMs);
    return () => clearInterval(interval);
  }, [isOpen, isPlaying]);

  if (!isOpen) return null;

  const chapter = DEMO_CHAPTERS[activeIndex];

  const handleJumpToChatbot = () => {
    onClose();
    setTimeout(() => {
      const target = document.getElementById('chatbot-demo');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#061c1a]/70 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-5"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pivodent Interactive Product Demo"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-[#d6e6e4] rounded-[20px] shadow-[0_28px_80px_rgba(6,28,26,0.38)] w-full max-w-[980px] max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* ── Modal Top Bar ── */}
        <div className="border-b border-[#e8f0ef] px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-8 rounded-[9px] bg-[#edf7f6] border border-[#cde7e3] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[#004E47] text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                play_circle
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[#0b2b29] text-[15px] font-bold leading-tight truncate">
                  Pivodent Interactive Tour
                </h2>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#e6f5f3] text-[#0f766e] text-[10px] font-bold">
                  {activeIndex + 1} / {DEMO_CHAPTERS.length}
                </span>
              </div>
              <p className="text-[#7d9290] text-[11px] leading-tight truncate">
                Explore how Pivodent streamlines your clinic in 2 minutes
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] border border-[#dce8e6] bg-[#f7fbfa] hover:bg-[#edf5f4] text-[#173a37] text-[11.5px] font-semibold transition-colors cursor-pointer"
              aria-label={isPlaying ? 'Pause tour' : 'Play tour'}
            >
              <span className="material-symbols-outlined text-[16px] text-[#004E47]">
                {isPlaying ? 'pause' : 'play_arrow'}
              </span>
              <span className="hidden sm:inline">{isPlaying ? 'Pause' : 'Auto-play'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="size-8 rounded-[9px] flex items-center justify-center text-[#7d9290] hover:text-[#0b2b29] hover:bg-[#f2f7f6] transition-colors cursor-pointer"
              aria-label="Close demo"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* ── Main Content Split: Preview Stage + Chapters ── */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_275px] flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
          {/* Left Stage: Simulated App Window + Callouts */}
          <div className="bg-[#f3f8f7] p-4 sm:p-5 flex flex-col justify-between gap-3.5 min-w-0">
            {/* Segmented Story Progress Bar */}
            <div className="flex items-center gap-1.5 w-full">
              {DEMO_CHAPTERS.map((item, idx) => {
                const fillWidth =
                  idx < activeIndex ? 100 : idx === activeIndex ? progress : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goToChapter(idx)}
                    aria-label={`Jump to ${item.title}`}
                    className="flex-1 h-1.5 rounded-full bg-[#d8e7e5] overflow-hidden cursor-pointer"
                  >
                    <div
                      className="h-full bg-[#004E47] rounded-full transition-[width] duration-75"
                      style={{ width: `${fillWidth}%` }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Browser Mockup Frame */}
            <div className="bg-white border border-[#dce8e6] rounded-[14px] shadow-[0_10px_28px_rgba(12,56,52,0.08)] overflow-hidden flex flex-col">
              {/* Browser Header Chrome */}
              <div className="bg-[#f8fbfa] border-b border-[#e8f0ef] px-3.5 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[#ef6e67]/80" />
                  <span className="size-2.5 rounded-full bg-[#f5b942]/80" />
                  <span className="size-2.5 rounded-full bg-[#22c55e]/80" />
                </div>
                <div className="bg-white border border-[#e2ecea] rounded-md px-3 py-0.5 text-[10.5px] font-medium text-[#607a77] truncate max-w-[240px]">
                  https://{chapter.url}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="size-6 rounded-md hover:bg-[#e9f2f1] flex items-center justify-center text-[#5b7572] cursor-pointer"
                    aria-label="Previous chapter"
                  >
                    <span className="material-symbols-outlined text-[15px]">chevron_left</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="size-6 rounded-md hover:bg-[#e9f2f1] flex items-center justify-center text-[#5b7572] cursor-pointer"
                    aria-label="Next chapter"
                  >
                    <span className="material-symbols-outlined text-[15px]">chevron_right</span>
                  </button>
                </div>
              </div>

              {/* Screenshot Viewport */}
              <div className="relative aspect-[1024/464] w-full bg-white overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={chapter.id}
                    src={chapter.image}
                    alt={chapter.title}
                    initial={{ opacity: 0, scale: 1.015 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.99 }}
                    transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    className="w-full h-full object-contain block"
                  />
                </AnimatePresence>
              </div>
            </div>

            {/* Active Chapter Highlights Strip */}
            <div className="bg-white border border-[#dfeae8] rounded-[12px] p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[#0b2b29] text-[14px] font-bold leading-snug">
                  {chapter.title}
                </h3>
                <span className="text-[#1a8a7a] text-[11px] font-semibold shrink-0">
                  {chapter.tagline}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {chapter.highlights.map((point) => (
                  <div
                    key={point}
                    className="flex items-start gap-1.5 text-[11px] text-[#496966] leading-[15px]"
                  >
                    <span className="material-symbols-outlined text-[#1a8a7a] text-[14px] shrink-0 mt-0.5" style={{ fontVariationSettings: "'FILL' 1" }}>
                      check_circle
                    </span>
                    <span>{point}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Rail: Chapter Playlist */}
          <div className="border-t lg:border-t-0 lg:border-l border-[#e8f0ef] bg-white p-4 flex flex-col gap-2.5 lg:overflow-y-auto">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#7d9290] px-1">
              Walkthrough Chapters
            </span>
            <div className="flex flex-col gap-1.5">
              {DEMO_CHAPTERS.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goToChapter(idx)}
                    className={`w-full text-left p-2.5 rounded-[11px] border transition-all cursor-pointer flex items-start gap-2.5 ${
                      isActive
                        ? 'bg-[#edf7f6] border-[#bfe2dd] shadow-[0_2px_8px_rgba(0,78,71,0.06)]'
                        : 'bg-white border-transparent hover:bg-[#f7fbfa] hover:border-[#e5efed]'
                    }`}
                  >
                    <span
                      className={`size-6 rounded-[7px] flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 ${
                        isActive
                          ? 'bg-[#004E47] text-white'
                          : 'bg-[#edf3f2] text-[#5c7876]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[12.5px] font-bold leading-tight truncate ${
                            isActive ? 'text-[#0b2b29]' : 'text-[#315451]'
                          }`}
                        >
                          {item.title}
                        </span>
                        <span className="text-[10px] font-medium text-[#8ca09e] shrink-0">
                          {item.duration}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#7d9290] leading-[15px] mt-0.5 line-clamp-2">
                        {item.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── Footer Action Bar ── */}
        <div className="border-t border-[#e8f0ef] px-4 sm:px-6 py-3 bg-[#fbfdfd] flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleJumpToChatbot}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] border border-[#d6e6e4] bg-white hover:bg-[#f2f8f7] text-[#315451] text-[12.5px] font-semibold transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px] text-[#1a8a7a]">chat</span>
            <span>Try Live Messenger Bot Simulator</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              if (onGetStarted) onGetStarted();
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#00453f] hover:bg-[#003430] text-white text-[13px] font-bold shadow-[0_6px_16px_rgba(0,69,63,0.22)] transition-all cursor-pointer group"
          >
            <span>Start Free 14-Day Trial</span>
            <span className="material-symbols-outlined text-[16px] group-hover:translate-x-0.5 transition-transform">
              arrow_forward
            </span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
