import { useState, useEffect, useRef, useCallback } from 'react';
import {
  login as apiLogin,
  googleLogin as apiGoogleLogin,
  forgotPassword as apiForgotPassword,
  resendVerification as apiResendVerification,
} from '../../api';
import { useNotifications } from '../../context/NotificationContext';
import assets from '../../assets';
import { noCopyPasteProps } from '../../utils/clipboardGuard';
import { loginSchema, validateWithSchema } from '../../validation/schemas';

const FEATURES = [
  { icon: 'calendar_month',  label: 'Smart Scheduling',   desc: 'Appointment Booking' },
  { icon: 'clinical_notes',  label: 'Patient Records',    desc: 'HIPAA-compliant data management' },
  { icon: 'desktop_windows', label: 'Live Queue Console', desc: 'Real-time patient flow control' },
];

export default function LoginPage({ onLogin, onBack, onSwitchToRegister }) {
  const { showToast } = useNotifications();
  const [email, setEmail]               = useState('');
  const [password, setPassword]         = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading]       = useState(false);
  const [error, setError]               = useState('');
  const [fieldErrors, setFieldErrors]   = useState({});
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [resendLoading, setResendLoading]     = useState(false);
  const [resendCooldown, setResendCooldown]   = useState(0);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [authData, setAuthData]         = useState(null);
  const formRef = useRef(null);

  /* Forgot Password Modal States */
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail]         = useState('');
  const [forgotLoading, setForgotLoading]     = useState(false);
  const [forgotSent, setForgotSent]           = useState(false);
  const [forgotError, setForgotError]         = useState('');

  const [isGoogleLoaded, setIsGoogleLoaded] = useState(false);

  /* Entrance animation */
  useEffect(() => {
    const el = formRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.style.opacity   = '1';
      el.style.transform = 'translateY(0)';
    });
  }, []);

  /* Google OAuth button */
  const handleGoogleLoginResponse = useCallback(async (response) => {
    setIsLoading(true);
    setError('');
    try {
      const data = await apiGoogleLogin(response.credential);
      setAuthData(data);
      setShowSuccessModal(true);
    } catch (err) {
      const errorMsg = err.message || 'Google login failed.';
      setError(errorMsg);
      showToast(errorMsg, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  const initGoogle = useCallback(() => {
    if (typeof window === 'undefined') return false;

    // Google prohibits raw IP addresses (e.g. 192.168.x.x) as OAuth origins
    const isIpHost = /^(\d{1,3}\.){3}\d{1,3}$/.test(window.location.hostname);
    if (isIpHost && window.location.hostname !== '127.0.0.1') {
      console.warn('Google Sign-In requires localhost or an authorized domain, not a LAN IP address.');
    }

    if (typeof window.google === 'undefined' || !window.google.accounts?.id) {
      // If script is not yet present, inject it dynamically
      if (!document.querySelector('script[src*="accounts.google.com/gsi/client"]')) {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client?hl=en';
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      return false;
    }

    const legacyClientId = '587448436248-uqhrje8g096lj7qaq9qo6ct995vvog4b.apps.googleusercontent.com';
    const defaultClientId = '1094329747088-mk0nl6jnf893vm2k95ou65u4rkac36mn.apps.googleusercontent.com';
    const envClientId = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
    const clientId = envClientId && envClientId !== legacyClientId ? envClientId : defaultClientId;
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: handleGoogleLoginResponse,
      auto_select: false,
      cancel_on_tap_outside: true,
    });

    const btn = document.getElementById('googleSignInBtn');
    if (btn) {
      btn.innerHTML = '';
      const targetWidth = Math.min(400, Math.max(260, btn.parentElement?.offsetWidth || 400));
      window.google.accounts.id.renderButton(btn, {
        theme: 'outline',
        size: 'large',
        width: targetWidth,
        shape: 'rectangular',
        logo_alignment: 'center',
        text: 'signin_with',
        locale: 'en',
      });
      setIsGoogleLoaded(true);
    }
    return true;
  }, [handleGoogleLoginResponse]);

  useEffect(() => {
    let attempts = 0;
    let t;
    const checkGoogle = () => {
      if (initGoogle()) return;
      if (++attempts <= 30) {
        t = setTimeout(checkGoogle, 500);
      }
    };
    t = setTimeout(checkGoogle, 0);
    return () => clearTimeout(t);
  }, [initGoogle]);

  /* Resend verification cooldown timer */
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleResendVerification = async () => {
    if (!unverifiedEmail || resendCooldown > 0 || resendLoading) return;
    setResendLoading(true);
    try {
      const res = await apiResendVerification(unverifiedEmail);
      showToast(
        res?.message || 'A fresh verification email has been sent. Check your inbox and spam folder.',
        'success'
      );
      setResendCooldown(60);
    } catch (err) {
      const msg = err.message || 'Failed to resend verification email.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setResendLoading(false);
    }
  };

  /* Form submit */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setUnverifiedEmail('');
    const check = validateWithSchema(loginSchema, { email, password });
    if (!check.success) {
      setFieldErrors(check.errors);
      const msg = Object.values(check.errors)[0] || 'Please fill in all fields.';
      setError(msg);
      showToast(msg, 'warning');
      return;
    }
    setIsLoading(true);
    try {
      const data = await apiLogin(check.data.email, check.data.password);
      setAuthData(data);
      setShowSuccessModal(true);
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors);
      }
      if (err.data?.requires_verification) {
        setUnverifiedEmail(err.data?.email || check.data.email);
      }
      const errorMsg = err.message || 'Invalid credentials. Please try again.';
      setError(errorMsg);
      showToast(errorMsg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleProceed = useCallback(() => {
    if (authData) {
      onLogin(authData);
    }
  }, [authData, onLogin]);

  useEffect(() => {
    if (!showSuccessModal || !authData) return;
    const timer = setTimeout(() => {
      handleProceed();
    }, 450);
    return () => clearTimeout(timer);
  }, [showSuccessModal, authData, handleProceed]);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex bg-white text-slate-900 font-sans relative overflow-x-hidden">
      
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
              Log in Successfully!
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
            <p className="text-[12px] text-slate-400 font-medium mt-4">
              Opening your dashboard...
            </p>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════
          LEFT  —  Brand Visual Panel (Matches user mockup)
      ════════════════════════════════════════════════ */}
      <div className="hidden lg:flex lg:w-[50%] xl:w-[52%] lg:h-full relative flex-col justify-between p-8 xl:p-11 overflow-hidden select-none">
        
        {/* Background Dentist Image */}
        <div 
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${assets.authRectangle || assets.authBg})` }}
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

        {/* Middle: Headline + Paragraph */}
        <div className="relative z-10 my-auto py-4 max-w-lg">
          <h2 className="text-[36px] xl:text-[42px] font-black text-white leading-[1.1] tracking-tight mb-3.5 drop-shadow-sm">
            Orchestrate<br />
            healthcare<br />
            with clarity.
          </h2>
          <p className="text-white/85 text-[14.5px] xl:text-[15.5px] font-medium leading-relaxed max-w-md drop-shadow-xs">
            The precision-built dental management platform trusted by modern clinics to eliminate administrative friction.
          </p>
        </div>

        {/* Bottom: 3 Rounded Feature Icons List */}
        <div className="relative z-10 space-y-2.5">
          {FEATURES.map(({ icon, label, desc }) => (
            <div key={label} className="flex items-center gap-3 group">
              <div className="w-9 h-9 rounded-xl bg-white/90 backdrop-blur-md flex items-center justify-center shrink-0 shadow-sm border border-white/40">
                <span className="material-symbols-outlined text-[#004E47]" style={{ fontSize: '19px', fontVariationSettings: "'FILL' 1" }}>
                  {icon}
                </span>
              </div>
              <div>
                <p className="text-[13px] font-bold text-white leading-tight drop-shadow-xs">{label}</p>
                <p className="text-[11.5px] text-white/80 font-medium">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ════════════════════════════════════════════════
          RIGHT  —  Form Panel (Matches user mockup)
      ════════════════════════════════════════════════ */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-8 lg:px-12 lg:py-7 xl:px-14 xl:py-8 min-h-screen lg:min-h-0 lg:h-full lg:overflow-y-auto bg-white relative">
        
        {/* Top: Back to site button */}
        <div className="flex justify-between items-center w-full shrink-0">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-700 transition-colors cursor-pointer group"
          >
            <span className="material-symbols-outlined text-[15px] group-hover:-translate-x-1 transition-transform">arrow_back</span>
            Back to site
          </button>

          {/* Mobile Logo indicator */}
          <div className="lg:hidden">
            <img src={assets.pivodentLogo} alt="Pivodent" className="h-6 w-auto object-contain" />
          </div>
        </div>

        {/* Centered Form Body */}
        <div className="flex-1 flex items-center justify-center py-4 lg:py-2">
          <div
            ref={formRef}
            className="w-full max-w-[400px]"
            style={{ opacity: 0, transform: 'translateY(16px)', transition: 'opacity 0.4s ease-out, transform 0.4s ease-out' }}
          >
            {/* Header */}
            <div className="mb-5">
              <h1 className="text-[30px] sm:text-[34px] font-black text-slate-950 tracking-tight leading-tight mb-1.5">
                Welcome back
              </h1>
              <p className="text-[14px] text-slate-500 font-medium">
                Sign in to your <strong className="text-slate-900 font-bold">Pivodent</strong> workspace.
              </p>
            </div>

            {/* Error banner */}
            {error && (
              <div className="flex flex-col gap-2.5 px-4 py-2.5 rounded-xl mb-4 text-[12.5px] font-semibold bg-red-50 text-red-700 border border-red-200">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-red-600 shrink-0" style={{ fontSize: '18px' }}>error</span>
                  <span>{error}</span>
                </div>
                {unverifiedEmail && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-red-200/70">
                    <span className="text-[12px] font-medium text-red-700/90">
                      Need a new verification link?
                    </span>
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={resendCooldown > 0 || resendLoading}
                      className={`px-3 py-1.5 rounded-lg text-[12px] font-bold transition-colors ${
                        resendCooldown > 0 || resendLoading
                          ? 'bg-red-100 text-red-400 cursor-not-allowed'
                          : 'bg-[#004E47] text-white hover:bg-[#003b36] cursor-pointer'
                      }`}
                    >
                      {resendLoading
                        ? 'Sending...'
                        : resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : 'Resend Verification Email'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              
              {/* Email Address */}
              <div>
                <label 
                  htmlFor="login-email" 
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                    mail
                  </span>
                  <input
                    id="login-email"
                    type="email"
                    maxLength={255}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                    }}
                    placeholder="you@clinic.com"
                    autoComplete="email"
                    required
                    className={`w-full h-11 pl-10 pr-4 rounded-xl border bg-white text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all shadow-2xs ${
                      fieldErrors.email ? 'border-red-400' : 'border-slate-200'
                    }`}
                  />
                </div>
                {fieldErrors.email && (
                  <p className="mt-1 text-[12px] text-red-600 font-medium">{fieldErrors.email}</p>
                )}
              </div>

              {/* Password */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label 
                    htmlFor="login-password" 
                    className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700"
                  >
                    Password
                  </label>
                  <button 
                    type="button" 
                    onClick={() => {
                      setShowForgotModal(true);
                      setForgotEmail(email || '');
                      setForgotSent(false);
                      setForgotError('');
                    }}
                    className="text-[11.5px] font-medium text-slate-400 hover:text-slate-600 cursor-pointer transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <span className="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                    lock
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    maxLength={255}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                    }}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    {...noCopyPasteProps}
                    required
                    className={`w-full h-11 pl-10 pr-11 rounded-xl border bg-white text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all shadow-2xs ${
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
                  <p className="mt-1 text-[12px] text-red-600 font-medium">{fieldErrors.password}</p>
                )}
              </div>

              {/* Primary Sign In Button */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 rounded-xl font-bold text-[13px] uppercase tracking-widest text-white bg-[#00453f] hover:bg-[#003430] active:scale-[0.99] flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(0,69,63,0.22)] hover:shadow-[0_8px_25px_rgba(0,69,63,0.32)] transition-all cursor-pointer group"
                >
                  {isLoading ? (
                    <>
                      <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In</span>
                      <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
                        arrow_forward
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Divider OR */}
            <div className="flex items-center gap-4 my-4">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">or</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            {/* Google OAuth Button - Full-width aligned with form */}
            <div className="w-full">
              <div id="googleSignInBtn" className={isGoogleLoaded ? 'w-full flex justify-center overflow-hidden rounded-xl' : 'hidden'} />
              {!isGoogleLoaded && (
                <button
                  type="button"
                  onClick={() => {
                    const isIpHost = /^(\d{1,3}\.){3}\d{1,3}$/.test(window.location.hostname);
                    if (isIpHost && window.location.hostname !== '127.0.0.1') {
                      showToast('Google OAuth does not support IP addresses. Please open http://localhost:5173 to sign in with Google.', 'warning');
                      return;
                    }

                    if (initGoogle()) {
                      window.google?.accounts?.id?.prompt();
                    } else {
                      showToast('Connecting to Google services... Please click again in a moment.', 'info');
                    }
                  }}
                  className="w-full h-11 rounded-xl border border-slate-200 hover:bg-slate-50 active:bg-slate-100 text-slate-700 font-semibold text-[13.5px] flex items-center justify-center gap-3 transition-colors cursor-pointer shadow-2xs"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                  <span>Sign in with Google</span>
                </button>
              )}
            </div>

            {/* Bottom: Switch to Register */}
            <p className="text-center text-[13px] text-slate-500 mt-5 font-medium">
              Don&apos;t have an account?{' '}
              <button 
                type="button" 
                onClick={onSwitchToRegister}
                className="font-bold text-slate-900 hover:text-[#004E47] transition-colors cursor-pointer"
              >
                Create Account
              </button>
            </p>
          </div>
        </div>

        {/* Bottom Placeholder / Legal spacer */}
        <div className="w-full text-center text-[11px] text-slate-400 shrink-0">
          © 2026 Pivodent SaaS. All rights reserved.
        </div>
      </div>

      {/* ── Forgot Password Modal (Pivodent Design) ── */}
      {showForgotModal && (
        <div
          className="fixed inset-0 z-50 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-4 animate-in fade-in duration-200"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        >
          <div className="bg-white border border-[#dfeae8] rounded-[14px] p-[28px] max-w-[450px] w-full shadow-[0px_22px_60px_0px_rgba(23,61,57,0.25)] relative flex flex-col">
            <button
              type="button"
              onClick={() => setShowForgotModal(false)}
              className="absolute right-[18px] top-[14px] text-[#839896] hover:text-[#102f2e] text-[28px] leading-[28px] cursor-pointer transition-colors"
              aria-label="Close"
            >
              ×
            </button>

            <div className="flex items-center gap-[14px] pr-6">
              <div className="bg-[#eef8f7] border border-[#cde2df] rounded-[10px] size-[44px] flex items-center justify-center shrink-0 text-[#004E47]">
                <span className="material-symbols-outlined text-[22px]">
                  {forgotSent ? 'mark_email_read' : 'lock_reset'}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[#1a8a7a] text-[9.5px] font-bold tracking-[1.15px] uppercase leading-[14px]">
                  Password Recovery
                </span>
                <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[26px] pt-[1px]">
                  {forgotSent ? 'Check your inbox' : 'Reset your password'}
                </h3>
              </div>
            </div>

            {forgotSent ? (
              <div className="mt-[18px] flex flex-col gap-4">
                <div className="bg-[#f2f8f7] border border-[#dfeae8] rounded-[10px] p-[14px] space-y-2.5">
                  <p className="text-[#315451] text-[12.5px] leading-[18px]">
                    If an account is registered with the email below, we have sent a password reset link:
                  </p>
                  <div className="flex items-center gap-2 bg-white border border-[#d6e7e4] rounded-[8px] px-3 py-2">
                    <span className="material-symbols-outlined text-[#1a8a7a] text-[16px] shrink-0">mail</span>
                    <span className="text-[13px] font-semibold text-[#102f2e] break-all select-all">
                      {forgotEmail}
                    </span>
                  </div>
                  <p className="text-[#607a77] text-[11.5px] leading-[17px]">
                    Check your spam folder if the email does not arrive within a few minutes.
                  </p>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotSent(false);
                      setForgotError('');
                    }}
                    className="flex-1 h-[40px] border border-[#dfeae8] bg-white hover:bg-[#f4f8f7] text-[#315451] rounded-[9px] text-[12.5px] font-semibold transition-colors cursor-pointer"
                  >
                    Try Another Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="flex-1 h-[40px] bg-[#004E47] hover:bg-[#003b36] text-white rounded-[9px] text-[12.5px] font-semibold transition-colors cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const trimmedEmail = forgotEmail.trim();
                  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
                    setForgotError('Please enter a valid email address.');
                    return;
                  }
                  setForgotLoading(true);
                  setForgotError('');
                  try {
                    await apiForgotPassword(trimmedEmail);
                    setForgotSent(true);
                  } catch (err) {
                    setForgotError(err.message || 'Failed to dispatch password reset email.');
                  } finally {
                    setForgotLoading(false);
                  }
                }}
                className="mt-[18px] space-y-4"
              >
                <div className="bg-[#f2f8f7] border border-[#dfeae8] rounded-[10px] p-[12px] text-[#315451] text-[12px] leading-[18px]">
                  Enter the email address associated with your clinic account and we will send you a secure password reset link.
                </div>

                {forgotError && (
                  <div className="p-[10px] bg-[#fff7f6] border border-[#f1d0cd] rounded-[9px] text-[12px] text-[#bd534d] font-medium flex items-start gap-2">
                    <span className="material-symbols-outlined text-[16px] text-[#bd534d] shrink-0 mt-0.5">error</span>
                    <span>{forgotError}</span>
                  </div>
                )}

                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                    Account email address
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={255}
                    value={forgotEmail}
                    onChange={(e) => {
                      setForgotEmail(e.target.value);
                      if (forgotError) setForgotError('');
                    }}
                    placeholder="doctor@clinic.com"
                    className="w-full h-[42px] px-3.5 rounded-[9px] border border-[#d3e2e0] bg-[#fbfdfd] text-[13px] text-[#102f2e] placeholder:text-[#9cb0ad] focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all"
                  />
                </div>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="w-1/2 h-[42px] border border-[#dfeae8] bg-white text-[#315451] rounded-[9px] text-[13px] font-semibold hover:bg-[#f4f8f7] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="w-1/2 h-[42px] bg-[#004E47] hover:bg-[#003b36] text-white rounded-[9px] text-[13px] font-semibold disabled:opacity-50 transition-colors cursor-pointer shadow-[0_2px_8px_rgba(0,78,71,0.18)]"
                  >
                    {forgotLoading ? 'Sending...' : 'Send Reset Link'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

