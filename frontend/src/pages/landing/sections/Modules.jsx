import { useState } from 'react';
import { motion } from 'framer-motion';
import { FADE_UP_VARIANTS, STAGGER_CONTAINER_VARIANTS, STAGGER_ITEM_VARIANTS } from '../constants.jsx';
import UnifiedBackground from './UnifiedBackground.jsx';

function SpotlightCard({
  children,
  variants,
  className = '',
  innerClassName = 'bg-white text-on-surface',
  glowColor = 'rgba(20, 184, 166, 0.12)',
  borderColor = 'rgba(20, 184, 166, 0.35)',
  defaultBorderColor = 'rgba(226, 232, 240, 0.75)',
  ...props
}) {
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    });
  };

  return (
    <motion.div
      variants={variants}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative overflow-hidden rounded-3xl p-[1.5px] transition-all duration-300 ${className}`}
      style={{
        background: isHovered
          ? `radial-gradient(300px circle at ${coords.x}px ${coords.y}px, ${borderColor}, transparent 80%)`
          : defaultBorderColor,
        boxShadow: isHovered
          ? `0 12px 32px ${glowColor.replace('0.12', '0.08')}`
          : '0 4px 20px rgba(0,0,0,0.02)'
      }}
      {...props}
    >
      <div className={`relative w-full h-full rounded-[22px] p-7 overflow-hidden transition-colors duration-300 ${innerClassName}`}>
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            background: `radial-gradient(320px circle at ${coords.x}px ${coords.y}px, ${glowColor}, transparent 80%)`,
            opacity: isHovered ? 1 : 0
          }}
        />
        <div className="relative z-10 h-full flex flex-col justify-between">
          {children}
        </div>
      </div>
    </motion.div>
  );
}

export default function Modules() {
  return (
    <section id="modules" className="py-20 relative overflow-hidden border-y border-slate-200/40">
      <UnifiedBackground />

      <div className="max-w-300 mx-auto px-6">
        {/* Section Header */}
        <motion.div
          className="text-center mb-14"
          variants={FADE_UP_VARIANTS}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-80px' }}
        >
          <h2 className="text-4xl md:text-5xl font-extrabold text-[#004E47] mb-4 tracking-tight leading-tight pb-1">
            One Workspace. Everything Included.
          </h2>
          <p className="text-[17px] md:text-[18px] text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Beyond messaging, email, and EHR—Pivodent handles your daily chair schedule, waiting queue, staff permissions, and clinic analytics in one place.
          </p>
        </motion.div>

        {/* Clean 6-Card Module Grid (No duplicated chatbot/EHR mockups) */}
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          variants={STAGGER_CONTAINER_VARIANTS}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-60px' }}
        >
          {/* Card 1: Appointment Scheduling */}
          <SpotlightCard
            variants={STAGGER_ITEM_VARIANTS}
            className="h-full"
            glowColor="rgba(59, 130, 246, 0.12)"
            borderColor="rgba(59, 130, 246, 0.35)"
          >
            <div>
              <div className="w-9 h-9 rounded-xl bg-[#F4F6F6] flex items-center justify-center mb-4">
                <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" className="text-[#004E47]">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </div>
              <h3 className="text-[19px] font-extrabold text-[#004E47] mb-2 tracking-tight">
                Appointment Scheduling
              </h3>
              <p className="text-slate-500 text-[14.5px] leading-relaxed mb-6">
                Calendar and list views with booking approvals, dentist assignment, and walk-in support.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <span
                  key={day}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-extrabold ${
                    day === 'Wed'
                      ? 'bg-[#004E47] text-white shadow-xs'
                      : 'bg-[#F4F6F6] text-[#7A8C89]'
                  }`}
                >
                  {day}
                </span>
              ))}
            </div>
          </SpotlightCard>

          {/* Card 2: Live Queue Manager */}
          <SpotlightCard
            variants={STAGGER_ITEM_VARIANTS}
            className="h-full"
            glowColor="rgba(20, 184, 166, 0.12)"
            borderColor="rgba(20, 184, 166, 0.35)"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-9 h-9 rounded-xl bg-[#F4F6F6] flex items-center justify-center">
                  <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" className="text-[#004E47]">
                    <line x1="18" y1="20" x2="18" y2="10" />
                    <line x1="12" y1="20" x2="12" y2="4" />
                    <line x1="6" y1="20" x2="6" y2="14" />
                  </svg>
                </div>
                <span className="bg-[#EAFDF8] text-[#005743] border border-[#A7F3D0]/60 text-[9.5px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  Real-Time
                </span>
              </div>
              <h3 className="text-[19px] font-extrabold text-[#004E47] mb-2 tracking-tight">
                Live Queue Manager
              </h3>
              <p className="text-slate-500 text-[14.5px] leading-relaxed mb-6">
                Track arriving patients from waiting room to &ldquo;In Chair&rdquo; and completion in one view.
              </p>
            </div>

            <div className="space-y-2 w-full">
              <div className="flex justify-between items-center bg-[#F8FAFA] px-3.5 py-2.5 rounded-xl border border-slate-100">
                <div className="flex items-center">
                  <span className="text-[11px] font-extrabold text-[#8C9A98]">#1</span>
                  <span className="text-[11.5px] font-extrabold text-slate-700 ml-2">Maria Santos</span>
                </div>
                <span className="px-2 py-0.5 bg-[#EAFDF8] text-[#005743] border border-[#A7F3D0]/40 rounded-md text-[9px] font-black">In Chair</span>
              </div>
              <div className="flex justify-between items-center bg-[#F8FAFA] px-3.5 py-2.5 rounded-xl border border-slate-100">
                <div className="flex items-center">
                  <span className="text-[11px] font-extrabold text-[#8C9A98]">#2</span>
                  <span className="text-[11.5px] font-extrabold text-slate-700 ml-2">John Reyes</span>
                </div>
                <span className="px-2 py-0.5 bg-[#FFF7ED] text-[#D97706] border border-[#FED7AA]/40 rounded-md text-[9px] font-black">Waiting</span>
              </div>
            </div>
          </SpotlightCard>

          {/* Card 3: Digital Prescriptions */}
          <SpotlightCard
            variants={STAGGER_ITEM_VARIANTS}
            className="h-full"
            glowColor="rgba(139, 92, 246, 0.12)"
            borderColor="rgba(139, 92, 246, 0.35)"
          >
            <div>
              <div className="w-9 h-9 rounded-xl bg-[#F4F6F6] flex items-center justify-center mb-4">
                <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" className="text-[#004E47]">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="12" y1="18" x2="12" y2="12" />
                  <line x1="9" y1="15" x2="15" y2="15" />
                </svg>
              </div>
              <h3 className="text-[19px] font-extrabold text-[#004E47] mb-2 tracking-tight">
                Digital Prescriptions (e-Rx)
              </h3>
              <p className="text-slate-500 text-[14.5px] leading-relaxed mb-6">
                Dentist-issued, print-ready prescriptions with medication, dosage, and clinic details.
              </p>
            </div>

            <div className="border border-slate-100 rounded-2xl p-3.5 bg-[#F5F9F9] text-[11px] space-y-2 w-full">
              <div className="flex justify-between items-center text-[9px] font-extrabold text-[#7A8C89]">
                <span>Rx Prescription</span>
                <span>Dr. J. Cruz, DMD</span>
              </div>
              <div className="h-px bg-slate-200/60" />
              <div className="flex justify-between font-extrabold text-slate-800">
                <span>Amoxicillin 500mg</span>
                <span>Qty: 21</span>
              </div>
              <div className="text-slate-500 font-medium text-[10px]">
                1 capsule every 8 hours for 7 days.
              </div>
            </div>
          </SpotlightCard>

          {/* Card 4: 4-Role Staff Access */}
          <SpotlightCard
            variants={STAGGER_ITEM_VARIANTS}
            className="h-full"
            glowColor="rgba(20, 184, 166, 0.12)"
            borderColor="rgba(20, 184, 166, 0.35)"
          >
            <div>
              <div className="w-9 h-9 rounded-xl bg-[#F4F6F6] flex items-center justify-center mb-4">
                <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" className="text-[#004E47]">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </div>
              <h3 className="text-[19px] font-extrabold text-[#004E47] mb-2 tracking-tight">
                4-Role Staff Access
              </h3>
              <p className="text-slate-500 text-[14.5px] leading-relaxed mb-6">
                Dedicated dashboards and server-enforced permissions for every member of your clinic team.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 w-full">
              {[
                { label: 'Owner', bg: 'bg-[#004E47] text-white', status: 'Clinic & Billing' },
                { label: 'Admin', bg: 'bg-[#006A60] text-white', status: 'Ops & Inbox' },
                { label: 'Dentist', bg: 'bg-[#EAFDF8] text-[#005743] border border-[#A7F3D0]/60', status: 'SOAP & e-Rx' },
                { label: 'Assistant', bg: 'bg-[#F4F6F6] text-slate-700 border border-slate-200/70', status: 'Front Desk' }
              ].map((role) => (
                <div key={role.label} className={`flex flex-col items-center py-2 px-2 rounded-xl ${role.bg} text-center`}>
                  <span className="text-[11px] font-extrabold tracking-tight">{role.label}</span>
                  <span className="text-[8.5px] opacity-80 font-bold uppercase mt-0.5 tracking-wider">{role.status}</span>
                </div>
              ))}
            </div>
          </SpotlightCard>

          {/* Card 5: No-Show & Policy Protection */}
          <SpotlightCard
            variants={STAGGER_ITEM_VARIANTS}
            className="h-full"
            glowColor="rgba(245, 158, 11, 0.12)"
            borderColor="rgba(245, 158, 11, 0.35)"
          >
            <div>
              <div className="w-9 h-9 rounded-xl bg-[#F4F6F6] flex items-center justify-center mb-4">
                <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" className="text-[#004E47]">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
              <h3 className="text-[19px] font-extrabold text-[#004E47] mb-2 tracking-tight">
                No-Show &amp; Cutoff Policies
              </h3>
              <p className="text-slate-500 text-[14.5px] leading-relaxed mb-6">
                Configure grace periods and cancellation windows to protect chair time and log missed visits.
              </p>
            </div>

            <div className="rounded-2xl p-3.5 bg-[#FFF7ED] border border-amber-200/50 text-[11px] space-y-1.5 w-full text-left">
              <div className="flex items-center gap-1.5 text-[9px] font-extrabold text-[#D97706] bg-white border border-amber-200/60 rounded-full px-2.5 py-0.5 w-fit">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
                15-min Grace Period
              </div>
              <p className="font-extrabold text-slate-800 text-[11.5px] mt-1">
                Missed Slot Flagged Automatically
              </p>
              <p className="text-slate-500 font-semibold text-[9.5px] leading-snug">
                Chair freed for walk-in patients
              </p>
            </div>
          </SpotlightCard>

          {/* Card 6: Reports & Exports */}
          <SpotlightCard
            variants={STAGGER_ITEM_VARIANTS}
            className="h-full"
            glowColor="rgba(6, 182, 212, 0.12)"
            borderColor="rgba(6, 182, 212, 0.35)"
          >
            <div>
              <div className="w-9 h-9 rounded-xl bg-[#F4F6F6] flex items-center justify-center mb-4">
                <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" className="text-[#004E47]">
                  <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
                  <path d="M22 12A10 10 0 0 0 12 2v10z" />
                </svg>
              </div>
              <h3 className="text-[19px] font-extrabold text-[#004E47] mb-2 tracking-tight">
                Clinic Reports &amp; Exports
              </h3>
              <p className="text-slate-500 text-[14.5px] leading-relaxed mb-6">
                Monitor completed treatments, no-show trends, and service breakdown with CSV exports.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { name: 'Revenue Overview', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
                { name: 'Service Mix', bg: 'bg-blue-50 text-blue-700 border-blue-200' },
                { name: 'CSV Export', bg: 'bg-slate-100 text-slate-700 border-slate-200' }
              ].map((item) => (
                <div
                  key={item.name}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${item.bg}`}
                >
                  {item.name}
                </div>
              ))}
            </div>
          </SpotlightCard>
        </motion.div>
      </div>
    </section>
  );
}
