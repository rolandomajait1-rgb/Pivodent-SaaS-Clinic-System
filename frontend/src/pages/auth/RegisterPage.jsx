import { useState, useEffect, useRef } from 'react';
import { register as apiRegister, resendVerification } from '../../api';
import { useNotifications } from '../../context/NotificationContext';
import assets from '../../assets';
import { noCopyPasteProps } from '../../utils/clipboardGuard';
import { registerSchema, validateWithSchema } from '../../validation/schemas';

export default function RegisterPage({ onRegister, onBack, onSwitchToLogin }) {
  const { showToast } = useNotifications();
  // step: 0 = Free Trial Overview, 1 = Clinic Details, 2 = Owner Credentials
  const [step, setStep] = useState(0);

  // Form State
  const [clinicName, setClinicName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [address, setAddress] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  // Status State
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [authData, setAuthData] = useState(null);
  
  const formRef = useRef(null);

  /* Resend countdown timer */
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  /* Entrance animation */
  useEffect(() => {
    const el = formRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      el.style.transform = 'translateY(0)';
    });
  }, [step]);

  const handleBackClick = () => {
    setError('');
    if (step === 2) {
      setStep(1);
    } else if (step === 1) {
      setStep(0);
    } else {
      onBack();
    }
  };

  /* Form submit */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    if (step === 1) {
      const nextErrors = {};
      const step1Check = validateWithSchema(
        registerSchema.pick({ clinic_name: true, phone: true }),
        { clinic_name: clinicName, phone: contactNumber }
      );
      if (!step1Check.success) {
        if (step1Check.errors.clinic_name) nextErrors.clinic_name = step1Check.errors.clinic_name;
        if (step1Check.errors.phone) nextErrors.contact_number = step1Check.errors.phone;
      }
      if (!contactNumber.trim()) {
        nextErrors.contact_number = 'Contact number is required.';
      }
      if (!address.trim() || address.trim().length < 3) {
        nextErrors.address = 'Clinic address is required (at least 3 characters).';
      } else if (address.trim().length > 255) {
        nextErrors.address = 'Clinic address must be at most 255 characters.';
      }

      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        const msg = Object.values(nextErrors)[0];
        setError(msg);
        showToast(msg, 'warning');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      const check = validateWithSchema(registerSchema, {
        clinic_name: clinicName,
        name: ownerName,
        email,
        password,
        phone: contactNumber,
      });

      const nextErrors = {};
      if (!check.success) {
        Object.assign(nextErrors, check.errors);
        if (nextErrors.name) {
          nextErrors.owner_name = nextErrors.name;
          delete nextErrors.name;
        }
        if (nextErrors.phone) {
          nextErrors.contact_number = nextErrors.phone;
          delete nextErrors.phone;
        }
      }
      if (!passwordConfirmation) {
        nextErrors.password_confirmation = 'Please confirm your password.';
      } else if (password !== passwordConfirmation) {
        nextErrors.password_confirmation = 'Passwords do not match.';
      }

      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        const msg = Object.values(nextErrors)[0];
        setError(msg);
        showToast(msg, 'warning');
        return;
      }

      setIsLoading(true);
      try {
        const data = await apiRegister({
          clinic_name: clinicName.trim(),
          owner_name: ownerName.trim(),
          email: email.trim(),
          password,
          password_confirmation: passwordConfirmation,
          contact_number: contactNumber.trim(),
          address: address.trim(),
        });
        if (data.requires_verification) {
          setShowVerificationModal(true);
          showToast('Verification email sent! Please check your inbox.', 'info');
        } else {
          setAuthData(data);
          setShowSuccessModal(true);
        }
      } catch (err) {
        if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
          setFieldErrors(err.fieldErrors);
          if (err.fieldErrors.clinic_name || err.fieldErrors.contact_number || err.fieldErrors.address) {
            setStep(1);
          }
        }
        const emailDeliveryFailed = err.data?.verification_email_sent === false;
        const errorMsg = emailDeliveryFailed
          ? err.data?.message || 'Your account was created, but the verification email could not be sent. Please contact support.'
          : err.message || 'Registration failed. Please try again.';
        setError(errorMsg);
        showToast(errorMsg, 'error');
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0 || resendLoading) return;
    setResendLoading(true);
    try {
      const res = await resendVerification(email);
      showToast(
        res?.message || 'A fresh verification email has been sent. Check your inbox and spam folder.',
        'success'
      );
      setResendCooldown(60);
    } catch (err) {
      const msg = err.message || 'Failed to resend verification link.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setResendLoading(false);
    }
  };

  const handleProceed = () => {
    if (authData) {
      onRegister(authData);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex bg-white text-slate-900 font-sans relative overflow-x-hidden">
      
      {/* ════════════════════════════════════════════════
          EMAIL VERIFICATION PENDING MODAL (PIVODENT DESIGN)
      ════════════════════════════════════════════════ */}
      {showVerificationModal && (
        <div
          className="fixed inset-0 z-50 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-4 animate-in fade-in duration-200"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        >
          <div className="bg-white border border-[#dfeae8] rounded-[14px] p-[28px] w-full max-w-[460px] shadow-[0px_22px_60px_0px_rgba(23,61,57,0.25)] relative flex flex-col">
            {/* Close button */}
            <button
              type="button"
              onClick={() => {
                setShowVerificationModal(false);
                if (onSwitchToLogin) onSwitchToLogin();
              }}
              className="absolute right-[18px] top-[14px] text-[#839896] hover:text-[#102f2e] text-[28px] leading-[28px] cursor-pointer transition-colors"
              aria-label="Close"
            >
              ×
            </button>

            {/* Header */}
            <div className="flex items-center gap-[14px] pr-6">
              <div className="bg-[#eef8f7] border border-[#cde2df] rounded-[10px] size-[44px] flex items-center justify-center shrink-0 text-[#004E47]">
                <span className="material-symbols-outlined text-[22px]">mark_email_unread</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[#1a8a7a] text-[9.5px] font-bold tracking-[1.15px] uppercase leading-[14px]">
                  Email Verification
                </span>
                <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[26px] pt-[1px]">
                  Verify your email address
                </h3>
              </div>
            </div>

            {/* Recipient & Context Box */}
            <div className="mt-[18px] bg-[#f2f8f7] border border-[#dfeae8] rounded-[10px] p-[14px] space-y-2.5">
              <p className="text-[#315451] text-[12.5px] leading-[18px]">
                We sent an activation link to your inbox:
              </p>
              <div className="flex items-center gap-2 bg-white border border-[#d6e7e4] rounded-[8px] px-3 py-2">
                <span className="material-symbols-outlined text-[#1a8a7a] text-[16px] shrink-0">mail</span>
                <span className="text-[13px] font-semibold text-[#102f2e] break-all select-all">
                  {email}
                </span>
              </div>
              <p className="text-[#607a77] text-[11.5px] leading-[17px]">
                Open the link within 24 hours to activate your clinic workspace. Check your spam or promotions folder if it does not arrive shortly.
              </p>
            </div>

            {/* Actions */}
            <div className="mt-[20px] flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resendCooldown > 0 || resendLoading}
                className={`w-full h-[42px] rounded-[9px] flex items-center justify-center gap-2 font-semibold text-[13px] transition-colors ${
                  resendCooldown > 0 || resendLoading
                    ? 'bg-[#edf3f2] text-[#839896] border border-[#dfeae8] cursor-not-allowed'
                    : 'bg-[#004E47] hover:bg-[#003b36] text-white cursor-pointer shadow-[0_2px_8px_rgba(0,78,71,0.18)]'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">
                  {resendLoading ? 'progress_activity' : 'forward_to_inbox'}
                </span>
                <span>
                  {resendLoading
                    ? 'Sending verification email...'
                    : resendCooldown > 0
                    ? `Resend available in ${resendCooldown}s`
                    : 'Resend Verification Email'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowVerificationModal(false);
                  if (onSwitchToLogin) onSwitchToLogin();
                }}
                className="w-full h-[40px] rounded-[9px] border border-[#dfeae8] bg-white hover:bg-[#f4f8f7] flex items-center justify-center font-semibold text-[12.5px] text-[#315451] transition-colors cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════
          SUCCESS MODAL (Matches user reference design)
      ════════════════════════════════════════════════ */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-[3px] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-4xl p-8 sm:p-9 max-w-97.5 w-full text-center shadow-[0_20px_50px_rgba(0,0,0,0.15)] relative border border-slate-100/80 flex flex-col items-center">
            {/* Close button */}
            <button
              onClick={handleProceed}
              className="absolute top-5 right-5 text-slate-300 hover:text-slate-500 transition-colors p-1 cursor-pointer"
              aria-label="Close"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            {/* Pivodent Logo */}
            <div className="mb-6 mt-2">
              <img src={assets.pivodentLogo} alt="Pivodent" className="h-14 w-auto object-contain mx-auto" />
            </div>

            {/* Title */}
            <h3 className="text-[22px] font-bold text-[#004E47] mb-7 tracking-tight leading-snug">
              Registered Successfully!
            </h3>

            {/* Checkmark Action Button */}
            <button
              onClick={handleProceed}
              className="bg-[#00B074] hover:bg-[#009e68] active:bg-[#008c5c] text-white w-36 h-11 rounded-full flex items-center justify-center shadow-[0_4px_14px_rgba(0,176,116,0.35)] hover:shadow-[0_6px_18px_rgba(0,176,116,0.45)] hover:scale-102 active:scale-98 transition-all cursor-pointer"
            >
              <svg className="w-6 h-6 stroke-white" fill="none" viewBox="0 0 24 24" strokeWidth="3.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════
          LEFT  —  Brand Visual Panel (Matches user mockup)
      ════════════════════════════════════════════════ */}
      <div className="hidden lg:flex lg:w-[50%] xl:w-[52%] lg:h-full relative flex-col justify-between p-8 xl:p-11 overflow-hidden select-none">
        
        {/* Background Body Image (Body.png) */}
        <div 
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${assets.authBody || assets.authRectangle})` }}
        />
        {/* Dark Teal Gradient Overlay */}
        <div 
          className="absolute inset-0 bg-cover bg-center pointer-events-none"
          style={{ backgroundImage: `url(${assets.authContainerGradient})` }}
        />
        <div className="absolute inset-0 bg-linear-to-tr from-[#001e1b]/80 via-primary/65 to-transparent pointer-events-none" />

        {/* Top: White Pill Badge with Logo */}
        <div className="relative z-10">
          <button
            onClick={onBack}
            className="inline-flex items-center bg-white px-5 py-1.5 rounded-full shadow-[0_4px_20px_rgba(0,0,0,0.18)] border border-white/80 transition-transform hover:scale-102 cursor-pointer"
          >
            <img src={assets.pivodentLogo} alt="Pivodent Logo" className="h-8 w-auto object-contain block" />
          </button>
        </div>

        {/* Middle Content */}
        {step === 0 ? (
          /* Free Trial Typography Stack (Image 1) */
          <div className="relative z-10 my-auto py-4 max-w-lg">
            <div className="space-y-0.5 mb-5">
              <div className="text-[#032a24]/50 font-black text-[38px] xl:text-[46px] uppercase tracking-tight leading-[0.95]">
                FREE TRIAL
              </div>
            
              <div className="text-white font-black text-[38px] xl:text-[46px] uppercase tracking-tight leading-[0.95] drop-shadow-sm">
                FREE TRIAL
              </div>
            </div>

            <h2 className="text-[26px] xl:text-[32px] font-black text-white leading-tight mb-2.5 drop-shadow-sm">
              The clinic software that gets out of your way.
            </h2>
            <p className="text-white/85 text-[14.5px] xl:text-[15.5px] font-medium leading-relaxed max-w-md drop-shadow-xs">
              Used by solo practitioners and multi-clinic groups across the Philippines.
            </p>
          </div>
        ) : (
          /* Registration Features View (Image 3) */
          <div className="relative z-10 my-auto py-4 max-w-lg">
            <h2 className="text-[34px] xl:text-[42px] font-black text-white leading-[1.1] tracking-tight mb-3.5 drop-shadow-sm">
              Launch your<br />
              clinic<br />
              in minutes.
            </h2>
            <p className="text-white/85 text-[14.5px] xl:text-[15.5px] font-medium leading-relaxed max-w-md mb-5 drop-shadow-xs">
              Join modern dental clinics using Pivodent to streamline operations, manage appointments, and deliver exceptional patient care.
            </p>

            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/90 backdrop-blur-md flex items-center justify-center shrink-0 shadow-sm border border-white/40">
                  <span className="material-symbols-outlined text-[#004E47]" style={{ fontSize: '18px', fontVariationSettings: "'FILL' 1" }}>
                    check_circle
                  </span>
                </div>
                <p className="text-[13px] font-bold text-white drop-shadow-xs">Free 14-day trial • No credit card required</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/90 backdrop-blur-md flex items-center justify-center shrink-0 shadow-sm border border-white/40">
                  <span className="material-symbols-outlined text-[#004E47]" style={{ fontSize: '18px', fontVariationSettings: "'FILL' 1" }}>
                    speed
                  </span>
                </div>
                <p className="text-[13px] font-bold text-white drop-shadow-xs">Setup in under 5 minutes</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/90 backdrop-blur-md flex items-center justify-center shrink-0 shadow-sm border border-white/40">
                  <span className="material-symbols-outlined text-[#004E47]" style={{ fontSize: '18px', fontVariationSettings: "'FILL' 1" }}>
                    support_agent
                  </span>
                </div>
                <p className="text-[13px] font-bold text-white drop-shadow-xs">24/7 customer support included</p>
              </div>
            </div>
          </div>
        )}

        {/* Bottom: Security footnote */}
        <div className="relative z-10 flex items-center gap-2">
          <span className="material-symbols-outlined text-white/80" style={{ fontSize: '17px' }}>shield_lock</span>
          <span className="text-[12px] text-white/80 font-medium">
            256-bit TLS Encryption · HIPAA Compliant Infrastructure
          </span>
        </div>
      </div>

      {/* ════════════════════════════════════════════════
          RIGHT  —  Form / Trial Panel (Matches user mockup)
      ════════════════════════════════════════════════ */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-8 lg:px-12 lg:py-7 xl:px-14 xl:py-8 min-h-screen lg:min-h-0 lg:h-full lg:overflow-y-auto bg-white relative">
        
        {/* Top: Back button */}
        <div className="flex justify-between items-center w-full shrink-0">
          <button
            onClick={handleBackClick}
            className="inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-700 transition-colors cursor-pointer group"
          >
            <span className="material-symbols-outlined text-[15px] group-hover:-translate-x-1 transition-transform">arrow_back</span>
            {step === 0 ? 'Back to site' : step === 1 ? 'Back to trial details' : 'Back to clinic details'}
          </button>

          {/* Mobile Logo indicator */}
          <div className="lg:hidden">
            <img src={assets.pivodentLogo} alt="Pivodent" className="h-6 w-auto object-contain" />
          </div>
        </div>

        {/* Centered Panel Content */}
        <div className="flex-1 flex items-center justify-center py-4 lg:py-2">
          <div
            ref={formRef}
            className="w-full max-w-[420px]"
            style={{ opacity: 0, transform: 'translateY(16px)', transition: 'opacity 0.4s ease-out, transform 0.4s ease-out' }}
          >
            
            {/* ── SCREEN 1: 14 DAYS FREE TRIAL OVERVIEW ── */}
            {step === 0 && (
              <div className="space-y-4">
                {/* Header */}
                <div>
                  <h1 className="text-[32px] sm:text-[38px] font-black text-slate-950 tracking-tight leading-[1.08]">
                    14 days.<br />
                    No card needed.
                  </h1>
                  <p className="text-[14px] text-slate-500 font-medium mt-1.5">
                    Full Professional access from the moment you sign up.
                  </p>
                </div>

                {/* 3 Benefit Feature Cards */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-start gap-3.5 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100">
                    <div className="w-9 h-9 rounded-2xl bg-teal-50 flex items-center justify-center shrink-0 border border-teal-100/80">
                      <span className="material-symbols-outlined text-[#004E47]" style={{ fontSize: '19px', fontVariationSettings: "'FILL' 1" }}>
                        calendar_today
                      </span>
                    </div>
                    <div>
                      <h4 className="text-[14px] font-bold text-slate-900">Everything on Day 1</h4>
                      <p className="text-[12.5px] text-slate-500 font-medium">Appointments, EHR, and reminders fully unlocked.</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100">
                    <div className="w-9 h-9 rounded-2xl bg-teal-50 flex items-center justify-center shrink-0 border border-teal-100/80">
                      <span className="material-symbols-outlined text-[#004E47]" style={{ fontSize: '19px', fontVariationSettings: "'FILL' 1" }}>
                        group
                      </span>
                    </div>
                    <div>
                      <h4 className="text-[14px] font-bold text-slate-900">Whole team included</h4>
                      <p className="text-[12.5px] text-slate-500 font-medium">Add dentists, staff, and front desk with no seat limits.</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100">
                    <div className="w-9 h-9 rounded-2xl bg-teal-50 flex items-center justify-center shrink-0 border border-teal-100/80">
                      <span className="material-symbols-outlined text-[#004E47]" style={{ fontSize: '19px', fontVariationSettings: "'FILL' 1" }}>
                        shield
                      </span>
                    </div>
                    <div>
                      <h4 className="text-[14px] font-bold text-slate-900">Your data, always safe</h4>
                      <p className="text-[12.5px] text-slate-500 font-medium">Trial ends without a plan? Read-only. Nothing deleted.</p>
                    </div>
                  </div>
                </div>

                {/* Timeline Progress */}
                <div className="pt-1 pb-0.5">
                  <div className="relative flex justify-between items-start px-3">
                    {/* Connecting line */}
                    <div className="absolute left-8 right-8 top-[6px] h-[1.5px] bg-slate-200" />
                    
                    {/* Step 1 */}
                    <div className="relative z-10 flex flex-col items-center">
                      <div className="w-3 h-3 rounded-full bg-[#004E47] border-2 border-white ring-2 ring-[#004E47]/20" />
                      <span className="text-[11px] font-bold text-slate-800 mt-1">Day 1</span>
                      <span className="text-[9.5px] text-slate-400 font-medium">Full access</span>
                    </div>

                    {/* Step 2 */}
                    <div className="relative z-10 flex flex-col items-center">
                      <div className="w-3 h-3 rounded-full bg-[#004E47] border-2 border-white ring-2 ring-[#004E47]/20" />
                      <span className="text-[11px] font-bold text-slate-800 mt-1">Day 7</span>
                      <span className="text-[9.5px] text-slate-400 font-medium">Check-in</span>
                    </div>

                    {/* Step 3 */}
                    <div className="relative z-10 flex flex-col items-center">
                      <div className="w-3 h-3 rounded-full bg-[#e11d48] border-2 border-white ring-2 ring-[#e11d48]/20" />
                      <span className="text-[11px] font-bold text-slate-800 mt-1">Day 14</span>
                      <span className="text-[9.5px] text-slate-400 font-medium">Choose plan</span>
                    </div>
                  </div>
                </div>

                {/* CTA Button: Start Free Trial */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-full py-3.5 px-8 rounded-2xl font-bold text-[14.5px] text-white bg-linear-to-r from-[#004E47] to-[#00A86B] hover:from-[#003831] hover:to-[#008f5a] active:scale-[0.99] flex items-center justify-center gap-2 shadow-[0_8px_25px_rgba(0,78,71,0.25)] hover:shadow-[0_10px_30px_rgba(0,78,71,0.35)] transition-all cursor-pointer group"
                  >
                    <span>Start Free Trial</span>
                    <span className="material-symbols-outlined text-[19px] group-hover:translate-x-1 transition-transform">
                      arrow_forward
                    </span>
                  </button>
                </div>

                {/* Bottom Switch to Login */}
                <p className="text-center text-[13px] text-slate-500 pt-0.5 font-medium">
                  Already have an account?{' '}
                  <button 
                    type="button" 
                    onClick={onSwitchToLogin}
                    className="font-bold text-slate-900 hover:text-[#004E47] transition-colors cursor-pointer"
                  >
                    Sign In
                  </button>
                </p>
              </div>
            )}

            {/* ── SCREEN 2 & 3: CLINIC & OWNER REGISTRATION FORMS ── */}
            {step > 0 && (
              <div>
                {/* Header */}
                <div className="mb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#004E47]">
                      {step === 1 ? 'Step 1 of 2: Clinic Details' : 'Step 2 of 2: Owner Credentials'}
                    </span>
                  </div>
                  <h1 className="text-[26px] sm:text-[30px] font-black text-slate-950 tracking-tight leading-tight">
                    {step === 1 ? 'Tell us about your clinic' : 'Create your credentials'}
                  </h1>
                  <p className="text-[13.5px] text-slate-500 font-medium mt-0.5">
                    {step === 1 ? 'Set up your clinic location and contact info.' : 'This will be used to log in to your admin workspace.'}
                  </p>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mb-4">
                  <div 
                    className="h-full bg-[#004E47] transition-all duration-300 rounded-full"
                    style={{ width: `${(step / 2) * 100}%` }}
                  />
                </div>

                {/* Error Banner */}
                {error && (
                  <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl mb-4 text-[12.5px] font-semibold bg-red-50 text-red-700 border border-red-200">
                    <span className="material-symbols-outlined text-red-600 shrink-0" style={{ fontSize: '18px' }}>error</span>
                    <span>{error}</span>
                  </div>
                )}

                {/* Form */}
                <form onSubmit={handleSubmit} noValidate className="space-y-3">
                  
                  {/* Step 1 Fields */}
                  {step === 1 && (
                    <>
                      {/* Clinic Name */}
                      <div>
                        <label htmlFor="reg-clinic-name" className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                          Clinic Name
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                            local_hospital
                          </span>
                          <input
                            id="reg-clinic-name"
                            type="text"
                            maxLength={150}
                            value={clinicName}
                            onChange={e => {
                              setClinicName(e.target.value);
                              if (fieldErrors.clinic_name) setFieldErrors(p => ({ ...p, clinic_name: '' }));
                            }}
                            placeholder="e.g. Happy Smiles Dental Clinic"
                            required
                            className={`w-full h-11 pl-10 pr-4 rounded-xl border bg-white text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all shadow-2xs ${
                              fieldErrors.clinic_name ? 'border-red-400' : 'border-slate-200'
                            }`}
                          />
                        </div>
                        {fieldErrors.clinic_name && (
                          <p className="mt-1 text-[11.5px] text-red-600 font-medium">{fieldErrors.clinic_name}</p>
                        )}
                      </div>

                      {/* Contact Number */}
                      <div>
                        <label htmlFor="reg-contact" className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                          Contact Number
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                            call
                          </span>
                          <input
                            id="reg-contact"
                            type="tel"
                            maxLength={25}
                            value={contactNumber}
                            onChange={e => {
                              setContactNumber(e.target.value);
                              if (fieldErrors.contact_number) setFieldErrors(p => ({ ...p, contact_number: '' }));
                            }}
                            placeholder="e.g. +63 912 345 6789"
                            required
                            className={`w-full h-11 pl-10 pr-4 rounded-xl border bg-white text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all shadow-2xs ${
                              fieldErrors.contact_number ? 'border-red-400' : 'border-slate-200'
                            }`}
                          />
                        </div>
                        {fieldErrors.contact_number && (
                          <p className="mt-1 text-[11.5px] text-red-600 font-medium">{fieldErrors.contact_number}</p>
                        )}
                      </div>

                      {/* Clinic Address */}
                      <div>
                        <label htmlFor="reg-address" className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                          Clinic Address
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined pointer-events-none absolute left-3.5 top-3 text-slate-400 text-[18px]">
                            location_on
                          </span>
                          <textarea
                            id="reg-address"
                            maxLength={255}
                            value={address}
                            onChange={e => {
                              setAddress(e.target.value);
                              if (fieldErrors.address) setFieldErrors(p => ({ ...p, address: '' }));
                            }}
                            placeholder="e.g. Unit 402 Medical Plaza, Makati City"
                            rows={2}
                            required
                            className={`w-full pl-10 pr-4 py-2.5 rounded-xl border bg-white text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all shadow-2xs resize-none ${
                              fieldErrors.address ? 'border-red-400' : 'border-slate-200'
                            }`}
                          />
                        </div>
                        {fieldErrors.address && (
                          <p className="mt-1 text-[11.5px] text-red-600 font-medium">{fieldErrors.address}</p>
                        )}
                      </div>

                      {/* Next Button */}
                      <div className="pt-1">
                        <button
                          type="submit"
                          className="w-full h-11 rounded-xl font-bold text-[13px] uppercase tracking-widest text-white bg-[#00453f] hover:bg-[#003430] active:scale-[0.99] flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(0,69,63,0.22)] hover:shadow-[0_8px_25px_rgba(0,69,63,0.32)] transition-all cursor-pointer group"
                        >
                          <span>Next: Owner Credentials</span>
                          <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
                            arrow_forward
                          </span>
                        </button>
                      </div>
                    </>
                  )}

                  {/* Step 2 Fields */}
                  {step === 2 && (
                    <>
                      {/* Owner Full Name */}
                      <div>
                        <label htmlFor="reg-owner-name" className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                          Owner Full Name
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                            person
                          </span>
                          <input
                            id="reg-owner-name"
                            type="text"
                            maxLength={150}
                            value={ownerName}
                            onChange={e => {
                              setOwnerName(e.target.value);
                              if (fieldErrors.owner_name) setFieldErrors(p => ({ ...p, owner_name: '' }));
                            }}
                            placeholder="e.g. Dr. Juan Santos"
                            required
                            className={`w-full h-10.5 pl-10 pr-4 rounded-xl border bg-white text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all shadow-2xs ${
                              fieldErrors.owner_name ? 'border-red-400' : 'border-slate-200'
                            }`}
                          />
                        </div>
                        {fieldErrors.owner_name && (
                          <p className="mt-1 text-[11.5px] text-red-600 font-medium">{fieldErrors.owner_name}</p>
                        )}
                      </div>

                      {/* Email Address */}
                      <div>
                        <label htmlFor="reg-email" className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                          Email Address
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                            mail
                          </span>
                          <input
                            id="reg-email"
                            type="email"
                            maxLength={255}
                            value={email}
                            onChange={e => {
                              setEmail(e.target.value);
                              if (fieldErrors.email) setFieldErrors(p => ({ ...p, email: '' }));
                            }}
                            placeholder="you@clinic.com"
                            autoComplete="email"
                            required
                            className={`w-full h-10.5 pl-10 pr-4 rounded-xl border bg-white text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all shadow-2xs ${
                              fieldErrors.email ? 'border-red-400' : 'border-slate-200'
                            }`}
                          />
                        </div>
                        {fieldErrors.email && (
                          <p className="mt-1 text-[11.5px] text-red-600 font-medium">{fieldErrors.email}</p>
                        )}
                      </div>

                      {/* Password */}
                      <div>
                        <label htmlFor="reg-password" className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                          Password (min. 8 chars)
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                            lock
                          </span>
                          <input
                            id="reg-password"
                            type={showPassword ? 'text' : 'password'}
                            maxLength={128}
                            value={password}
                            onChange={e => {
                              setPassword(e.target.value);
                              if (fieldErrors.password) setFieldErrors(p => ({ ...p, password: '' }));
                            }}
                            placeholder="••••••••"
                            autoComplete="new-password"
                            {...noCopyPasteProps}
                            required
                            className={`w-full h-10.5 pl-10 pr-11 rounded-xl border bg-white text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all shadow-2xs ${
                              fieldErrors.password ? 'border-red-400' : 'border-slate-200'
                            }`}
                          />
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => setShowPassword(p => !p)}
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer transition-colors p-1"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            title={showPassword ? 'Hide password' : 'Show password'}
                          >
                            <span className="material-symbols-outlined text-[19px]">
                              {showPassword ? 'visibility' : 'visibility_off'}
                            </span>
                          </button>
                        </div>
                        {fieldErrors.password && (
                          <p className="mt-1 text-[11.5px] text-red-600 font-medium">{fieldErrors.password}</p>
                        )}
                      </div>

                      {/* Confirm Password */}
                      <div>
                        <label htmlFor="reg-confirm-password" className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                          Confirm Password
                        </label>
                        <div className="relative">
                          <span className="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                            verified_user
                          </span>
                          <input
                            id="reg-confirm-password"
                            type={showPassword ? 'text' : 'password'}
                            maxLength={128}
                            value={passwordConfirmation}
                            onChange={e => {
                              setPasswordConfirmation(e.target.value);
                              if (fieldErrors.password_confirmation) setFieldErrors(p => ({ ...p, password_confirmation: '' }));
                            }}
                            placeholder="••••••••"
                            autoComplete="new-password"
                            {...noCopyPasteProps}
                            required
                            className={`w-full h-10.5 pl-10 pr-4 rounded-xl border bg-white text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all shadow-2xs ${
                              fieldErrors.password_confirmation ? 'border-red-400' : 'border-slate-200'
                            }`}
                          />
                        </div>
                        {fieldErrors.password_confirmation && (
                          <p className="mt-1 text-[11.5px] text-red-600 font-medium">{fieldErrors.password_confirmation}</p>
                        )}
                      </div>

                      {/* Submit / Create Account Button */}
                      <div className="flex gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="h-11 px-5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold text-[13px] uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={isLoading}
                          className="flex-1 h-11 rounded-xl font-bold text-[13px] uppercase tracking-widest text-white bg-[#00453f] hover:bg-[#003430] active:scale-[0.99] flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(0,69,63,0.22)] hover:shadow-[0_8px_25px_rgba(0,69,63,0.32)] transition-all cursor-pointer group"
                        >
                          {isLoading ? (
                            <>
                              <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                              <span>Creating Account...</span>
                            </>
                          ) : (
                            <>
                              <span>Create Account</span>
                              <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
                                arrow_forward
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </form>

                {/* Bottom Switch to Login */}
                <p className="text-center text-[13px] text-slate-500 mt-4 font-medium">
                  Already have an account?{' '}
                  <button 
                    type="button" 
                    onClick={onSwitchToLogin}
                    className="font-bold text-slate-900 hover:text-[#004E47] transition-colors cursor-pointer"
                  >
                    Sign In
                  </button>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Legal spacer */}
        <div className="w-full text-center text-[11px] text-slate-400 shrink-0">
          © 2026 Pivodent SaaS. All rights reserved.
        </div>
      </div>
    </div>
  );
}

