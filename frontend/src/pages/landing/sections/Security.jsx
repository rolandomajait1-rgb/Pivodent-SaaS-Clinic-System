import { Section, Container, Heading, FadeIn } from '../../../design-system';
import UnifiedBackground from './UnifiedBackground.jsx';

export default function Security() {
  return (
    <Section id="security" variant="white" className="py-20 md:py-24 relative overflow-hidden">
      <UnifiedBackground />

      <Container>
        {/* Section Header */}
        <FadeIn className="text-center mb-14">
          <Heading level={2} className="mb-5 text-slate-900">
            Built for Clinic Privacy &amp;<br />
            <span className="inline-block pb-1.5 text-transparent bg-clip-text bg-linear-to-r from-emerald-800 to-teal-600">Role-Based Control.</span>
          </Heading>
          <p className="text-[17px] text-slate-600 max-w-2xl mx-auto leading-relaxed font-medium">
            Patient records deserve careful boundaries. Pivodent isolates every clinic workspace and enforces strict backend permissions across your staff roles.
          </p>
        </FadeIn>

        {/* 4-Card Grounded Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-[1100px] mx-auto px-4">

          {/* Card 1: Top Left (8 cols) */}
          <div className="lg:col-span-8 bg-white border border-slate-200/70 rounded-[28px] p-8 flex flex-col justify-between min-h-[290px] shadow-[0_8px_30px_rgba(0,0,0,0.02)] hover:shadow-[0_18px_40px_rgba(0,78,71,0.06)] transition-all duration-300">
            <div className="flex justify-between items-start">
              <div className="w-11 h-11 rounded-[14px] bg-[#e6f4f1] text-[#0d9488] flex items-center justify-center select-none">
                <span className="material-symbols-outlined text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>
                  lock
                </span>
              </div>
              <span className="bg-[#e6f4f1] text-[#0d9488] px-3.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider">
                Authentication &amp; Transport
              </span>
            </div>

            <div className="my-5">
              <h3 className="text-[21px] font-black text-slate-800 tracking-tight leading-tight font-display mb-2">
                Encrypted Traffic &amp; Hashed Credentials
              </h3>
              <p className="text-slate-600 text-[15px] font-medium leading-relaxed">
                All clinic requests travel over HTTPS/TLS with token-based authentication via Laravel Sanctum. User passwords are salted and hashed with bcrypt—never stored or exposed in plain text.
              </p>
            </div>

            <div className="flex items-center gap-12 pt-4 border-t border-slate-100">
              <div>
                <p className="text-[18px] font-black text-slate-800 leading-snug">HTTPS / TLS</p>
                <p className="text-[10px] text-slate-400 font-bold tracking-wider uppercase mt-1">ENCRYPTED IN TRANSIT</p>
              </div>
              <div>
                <p className="text-[18px] font-black text-slate-800 leading-snug">Bcrypt</p>
                <p className="text-[10px] text-slate-400 font-bold tracking-wider uppercase mt-1">PASSWORD HASHING</p>
              </div>
            </div>
          </div>

          {/* Card 2: Top Right (4 cols, Dark Teal) */}
          <div className="lg:col-span-4 bg-[#0b241e] text-white rounded-[28px] p-8 flex flex-col justify-between min-h-[290px] shadow-sm relative overflow-hidden">
            <div>
              <span className="text-[10px] font-bold text-primary-fixed-dim tracking-widest uppercase">
                PHILIPPINE PRIVACY FOCUS
              </span>
              <p className="text-[36px] font-black text-white leading-tight my-4 tracking-tight font-display">
                RA 10173
              </p>
              <p className="text-primary-fixed/85 text-[15px] leading-relaxed font-medium">
                Designed around Philippine Data Privacy Act principles—your clinic owns its patient records with zero third-party data selling.
              </p>
            </div>

            <div className="pt-5 border-t border-white/10 flex items-center gap-2 text-[11.5px] font-bold text-emerald-300">
              <span className="material-symbols-outlined text-[16px]" style={{ fontVariationSettings: "'FILL' 1" }}>verified_user</span>
              Your clinic, your data—export anytime
            </div>
          </div>

          {/* Card 3: Bottom Left (6 cols) */}
          <div className="lg:col-span-6 bg-white border border-slate-200/70 rounded-[28px] p-8 flex flex-col justify-between min-h-[270px] shadow-[0_8px_30px_rgba(0,0,0,0.02)] hover:shadow-[0_18px_40px_rgba(0,78,71,0.06)] transition-all duration-300">
            <div className="flex justify-between items-start">
              <div className="w-11 h-11 rounded-[14px] bg-[#e6f4f1] text-[#0d9488] flex items-center justify-center select-none">
                <span className="material-symbols-outlined text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>
                  shield_lock
                </span>
              </div>
              <span className="bg-[#e6f4f1] text-[#0d9488] px-3.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider">
                Tenant Isolation
              </span>
            </div>

            <div className="my-5">
              <h3 className="text-[20px] font-black text-slate-800 tracking-tight leading-tight font-display mb-2">
                Clinic-Scoped Multi-Tenant Data
              </h3>
              <p className="text-slate-600 text-[15px] font-medium leading-relaxed">
                Every patient record, schedule, SOAP note, prescription, and Messenger thread is scoped to your clinic ID on the server—preventing cross-clinic access.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <div className="bg-slate-50 border border-slate-100 p-3 rounded-2xl flex-1 text-left">
                <p className="text-[11px] font-extrabold text-slate-400 tracking-wider uppercase">DATA SCOPE</p>
                <p className="text-[15px] font-black text-slate-800 mt-1 leading-snug">Per-Clinic Tenant</p>
              </div>
              <div className="bg-slate-50 border border-slate-100 p-3 rounded-2xl flex-1 text-left">
                <p className="text-[11px] font-extrabold text-slate-400 tracking-wider uppercase">CROSS-CLINIC ACCESS</p>
                <p className="text-[15px] font-black text-emerald-700 mt-1 leading-snug">Blocked by Policy</p>
              </div>
            </div>
          </div>

          {/* Card 4: Bottom Right (6 cols) */}
          <div className="lg:col-span-6 bg-white border border-slate-200/70 rounded-[28px] p-8 flex flex-col justify-between min-h-[270px] shadow-[0_8px_30px_rgba(0,0,0,0.02)] hover:shadow-[0_18px_40px_rgba(0,78,71,0.06)] transition-all duration-300">
            <div className="flex justify-between items-start">
              <div className="w-11 h-11 rounded-[14px] bg-[#e6f4f1] text-[#0d9488] flex items-center justify-center select-none">
                <span className="material-symbols-outlined text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>
                  admin_panel_settings
                </span>
              </div>
              <span className="bg-[#e6f4f1] text-[#0d9488] px-3.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider">
                Server-Enforced RBAC
              </span>
            </div>

            <div className="my-5">
              <h3 className="text-[20px] font-black text-slate-800 tracking-tight leading-tight font-display mb-2">
                Granular Clinical &amp; Staff Permissions
              </h3>
              <p className="text-slate-600 text-[15px] font-medium leading-relaxed">
                SOAP clinical notes and prescriptions are restricted to dentists, billing stays with clinic owners, and front-desk staff only access scheduling and patient intake.
              </p>
            </div>

            <div className="flex items-center gap-3 w-full">
              <div className="bg-slate-50 border border-slate-100 p-3 rounded-2xl flex-1">
                <p className="text-[11px] font-extrabold text-slate-400 tracking-wider uppercase">CLINICAL NOTES &amp; e-Rx</p>
                <p className="text-[15px] font-black text-slate-800 mt-1 leading-snug">Dentist Only</p>
              </div>
              <div className="bg-slate-50 border border-slate-100 p-3 rounded-2xl flex-1">
                <p className="text-[11px] font-extrabold text-slate-400 tracking-wider uppercase">SUBSCRIPTION &amp; PLANS</p>
                <p className="text-[15px] font-black text-slate-800 mt-1 leading-snug">Owner Only</p>
              </div>
            </div>
          </div>

        </div>
      </Container>
    </Section>
  );
}
