import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Buildings,
  ChatCircleDots,
  Check,
  CheckCircle,
  Clock,
  EnvelopeSimple,
  MapPin,
  Phone,
  Sparkle,
  WarningCircle,
} from '@phosphor-icons/react';
import { updateSettings, addService } from '../../api';
import { apiFetch } from '../../api/client';
import { useNotifications } from '../../context/NotificationContext';
import assets from '../../assets';

function validateFacebookOAuthUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:') return null;
    if (host !== 'facebook.com' && !host.endsWith('.facebook.com')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const STEPS = [
  { id: 1, label: 'Clinic Profile' },
  { id: 2, label: 'Services' },
  { id: 3, label: 'Auto-Reply' },
  { id: 4, label: 'Channels' },
];

const PRESET_TREATMENTS = [
  { id: 'checkup', name: 'General Check-up', price: 300, category: 'General Dentistry', desc: 'Comprehensive dental exam & assessment' },
  { id: 'cleaning', name: 'Teeth Cleaning', price: 600, category: 'Preventive', desc: 'Oral prophylaxis to remove plaque & tartar' },
  { id: 'filling', name: 'Tooth Filling (Pasta)', price: 800, category: 'Restorative', desc: 'Composite restoration for dental cavities' },
  { id: 'extraction', name: 'Tooth Extraction (Bunot)', price: 500, category: 'Oral Surgery', desc: 'Standard tooth extraction procedure' },
  { id: 'whitening', name: 'Teeth Whitening', price: 3000, category: 'Cosmetic Dentistry', desc: 'In-clinic brightening treatment' },
  { id: 'rootcanal', name: 'Root Canal Therapy', price: 5000, category: 'Endodontics', desc: 'Endodontic care for infected teeth' },
];

export default function OnboardingWizard({ clinicData, onComplete }) {
  const { showToast } = useNotifications();
  const [step, setStep] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('code') && params.has('state')) {
      return 4;
    }
    const savedStep = sessionStorage.getItem('onboarding_step');
    const parsed = savedStep ? parseInt(savedStep, 10) : 1;
    return parsed >= 1 && parsed <= 4 ? parsed : 1;
  });
  const [isSaving, setIsSaving] = useState(false);

  // Step 1: Clinic Profile
  const [clinicName, setClinicName] = useState(clinicData?.clinic_name || '');
  const [clinicPhone, setClinicPhone] = useState(clinicData?.contact_number || '');
  const [clinicHours, setClinicHours] = useState('09:00 AM - 06:00 PM');
  const [clinicAddress, setClinicAddress] = useState(clinicData?.address || '');
  const [fieldErrors, setFieldErrors] = useState({});

  // Step 2: Service Presets
  const [selectedPresets, setSelectedPresets] = useState({
    cleaning: true,
    checkup: true,
    filling: true,
    extraction: true,
    whitening: false,
    rootcanal: false,
  });

  // Step 3: Messenger Auto-Reply
  const [chatbotWelcome, setChatbotWelcome] = useState(
    'Hello! Welcome to {clinic_name}. I can help you book an appointment, check available schedules, or answer questions about our dental services.'
  );
  const [chatbotInstructions, setChatbotInstructions] = useState(
    'Teeth cleaning starts at PHP 600. We accept Cash, GCash, and major HMO cards.'
  );

  // Step 4: Channels (Facebook Messenger OAuth)
  const [fbConnected, setFbConnected] = useState(() => !!clinicData?.fb_page_integration?.is_active);
  const [fbPages, setFbPages] = useState([]);
  const [selectingFbPage, setSelectingFbPage] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [oauthError, setOauthError] = useState('');
  const [oauthSuccess, setOauthSuccess] = useState('');

  const resolveApiBaseUrl = () => {
    const rawApi = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '';
    return rawApi
      ? `${rawApi.replace(/\/api(\/dashboard|\/superadmin|\/public\/clinics)?\/?$/, '').replace(/\/+$/, '')}/api`
      : '/api';
  };

  useEffect(() => {
    const handleOAuthCallback = async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const state = params.get('state');

      if (code && state) {
        const provider = localStorage.getItem('oauth_provider');
        if (!provider) return;

        setOauthLoading(true);
        setOauthError('');
        setOauthSuccess('');

        try {
          localStorage.removeItem('oauth_provider');
          const apiBaseUrl = resolveApiBaseUrl();

          if (provider === 'facebook') {
            const res = await apiFetch(`${apiBaseUrl}/dashboard/facebook/callback`, {
              method: 'POST',
              body: JSON.stringify({ code, state }),
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || data.error || 'Facebook authentication failed.');
            setFbPages(data.pages || []);
            setSelectingFbPage(true);
            setOauthSuccess('Select a Facebook Page below to finish connecting.');
          }
        } catch (err) {
          setOauthError(err.message || 'Facebook authentication failed.');
        } finally {
          setOauthLoading(false);
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }
    };

    handleOAuthCallback();
  }, []);

  const handleConnectFacebook = async () => {
    setOauthLoading(true);
    setOauthError('');
    setOauthSuccess('');
    try {
      localStorage.setItem('oauth_provider', 'facebook');
      sessionStorage.setItem('onboarding_step', '4');
      const apiBaseUrl = resolveApiBaseUrl();

      const res = await apiFetch(`${apiBaseUrl}/dashboard/facebook/auth-url`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || 'Failed to get Facebook authentication URL.');
      const safeUrl = validateFacebookOAuthUrl(data.auth_url || data.url);
      if (!safeUrl) throw new Error('Invalid or untrusted Facebook authorization URL returned from server.');
      window.location.href = safeUrl;
    } catch (err) {
      setOauthError(err.message || 'Failed to start Facebook connection.');
      setOauthLoading(false);
    }
  };

  const handlePageSelect = async (page) => {
    setOauthLoading(true);
    setOauthError('');
    setOauthSuccess('');

    try {
      const apiBaseUrl = resolveApiBaseUrl();

      const res = await apiFetch(`${apiBaseUrl}/dashboard/facebook/connect`, {
        method: 'POST',
        body: JSON.stringify({
          page_id: page.id,
          page_name: page.name,
          page_access_token: page.access_token,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || 'Failed to connect Facebook page.');

      setFbConnected(true);
      setSelectingFbPage(false);
      setOauthSuccess(`Connected to ${page.name}.`);
    } catch (err) {
      setOauthError(err.message || 'Failed to connect Facebook page.');
    } finally {
      setOauthLoading(false);
    }
  };

  const parsePreview = (template) => {
    if (!template) return '';
    return template
      .replace(/{clinic_name}/g, clinicName.trim() || 'Your Dental Clinic')
      .replace(/{patient_name}/g, 'Maria Santos')
      .replace(/{owner_name}/g, 'Dr. Santos')
      .replace(/{clinic_phone}/g, clinicPhone.trim() || '0917 000 0000')
      .replace(/{clinic_address}/g, clinicAddress.trim() || 'Makati City');
  };

  const handleTogglePreset = (id) => {
    setSelectedPresets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allSelected = PRESET_TREATMENTS.every((t) => selectedPresets[t.id]);
  const handleToggleAllPresets = () => {
    const nextVal = !allSelected;
    const nextState = {};
    PRESET_TREATMENTS.forEach((t) => {
      nextState[t.id] = nextVal;
    });
    setSelectedPresets(nextState);
  };

  const validateStep1 = () => {
    const errors = {};
    const trimmedName = clinicName.trim();
    const trimmedPhone = clinicPhone.trim();
    const trimmedAddress = clinicAddress.trim();

    if (!trimmedName) errors.clinicName = 'Clinic name is required.';
    if (!trimmedPhone) {
      errors.clinicPhone = 'Contact number is required.';
    } else if (!/^[0-9+\-()\s]{7,25}$/.test(trimmedPhone)) {
      errors.clinicPhone = 'Enter a valid phone number (7 to 25 characters).';
    }
    if (!trimmedAddress) errors.clinicAddress = 'Clinic address is required.';

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      showToast(Object.values(errors)[0], 'warning');
      return false;
    }
    return true;
  };

  const goToStep = (targetStep) => {
    if (targetStep === step || isSaving) return;
    if (step === 1 && targetStep > 1 && !validateStep1()) return;
    setStep(targetStep);
    sessionStorage.setItem('onboarding_step', String(targetStep));
  };

  const handleNextStep = () => {
    if (step === 1 && !validateStep1()) return;
    const next = Math.min(4, step + 1);
    setStep(next);
    sessionStorage.setItem('onboarding_step', next.toString());
  };

  const handlePrevStep = () => {
    const prev = Math.max(1, step - 1);
    setStep(prev);
    sessionStorage.setItem('onboarding_step', prev.toString());
  };

  const handleCompleteSetup = async () => {
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    setIsSaving(true);
    try {
      const selectedList = PRESET_TREATMENTS.filter((t) => selectedPresets[t.id]);
      const failedServices = [];
      for (const treatment of selectedList) {
        try {
          await addService(treatment.name, treatment.price, { category: treatment.category });
        } catch (err) {
          console.error(`Error adding preset service ${treatment.name}:`, err);
          failedServices.push(treatment.name);
        }
      }

      await updateSettings({
        clinic_name: clinicName.trim(),
        contact_number: clinicPhone.trim(),
        address: clinicAddress.trim(),
        branding_settings: {
          operating_hours_text: clinicHours.trim(),
        },
        notification_settings: {
          sms_enabled: true,
          email_enabled: true,
          google_calendar_enabled: false,
          google_calendar_id: '',
          chatbot_enabled: true,
          chatbot_welcome_template: chatbotWelcome.trim(),
          chatbot_instructions: chatbotInstructions.trim(),
        },
      });

      sessionStorage.removeItem('onboarding_step');
      if (failedServices.length > 0) {
        showToast(
          `Setup saved, but ${failedServices.length} service(s) could not be added (${failedServices.join(', ')}). You can add them later in Settings.`,
          'warning'
        );
      } else {
        showToast('Clinic setup completed.', 'success');
      }
      if (onComplete) {
        onComplete();
      }
    } catch (err) {
      showToast(err.message || 'Error completing clinic setup.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const selectedTreatmentsList = PRESET_TREATMENTS.filter((t) => selectedPresets[t.id]);
  const clinicInitial = (clinicName.trim() || 'P').charAt(0).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0d1e1c]/50 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white border border-[#dfeae8] rounded-2xl w-full max-w-[980px] lg:h-[min(640px,90vh)] max-h-[92vh] shadow-[0_24px_60px_rgba(10,36,33,0.22)] flex flex-col overflow-hidden"
      >
        {/* ── UNIFIED FULL-WIDTH HEADER & STEPPER ── */}
        <div className="px-5 sm:px-7 py-4 border-b border-[#e6efed] bg-white shrink-0 flex flex-col md:flex-row md:items-center md:justify-between gap-3.5">
          {/* Brand */}
          <div className="flex items-center justify-between md:justify-start gap-3">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-[9px] bg-[#f4f9f8] border border-[#dfeae8] flex items-center justify-center shrink-0">
                <img
                  src={assets.dashboardLogo || assets.pivodentLogo}
                  alt="Pivodent"
                  className="size-5 object-contain"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-bold tracking-[0.02em] text-[#0c3433]">
                  PIVODENT
                </span>
                <span className="h-3.5 w-px bg-[#dce8e6]" />
                <span className="text-[12px] font-medium text-[#6c8582]">
                  Clinic Setup
                </span>
              </div>
            </div>

            <span className="md:hidden text-[11px] font-bold text-[#004E47] bg-[#f0f7f6] border border-[#d6e8e5] px-2.5 py-0.5 rounded-full">
              {step} / 4
            </span>
          </div>

          {/* Interactive Pill Stepper */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 md:pb-0">
            {STEPS.map((item, idx) => {
              const isCompleted = step > item.id;
              const isActive = step === item.id;
              const canClick = item.id <= step || (step === 1 && item.id === 2);
              return (
                <div key={item.id} className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => canClick && goToStep(item.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-all ${
                      isActive
                        ? 'bg-[#004E47] text-white shadow-[0_2px_8px_rgba(0,78,71,0.18)]'
                        : isCompleted
                        ? 'bg-[#edf8f4] text-[#004E47] hover:bg-[#e0f3ec] cursor-pointer'
                        : 'text-[#8aa09d] cursor-default'
                    }`}
                  >
                    <span
                      className={`size-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : isCompleted
                          ? 'bg-[#00B074] text-white'
                          : 'bg-[#edf3f2] text-[#7d9290]'
                      }`}
                    >
                      {isCompleted ? <Check size={10} weight="bold" /> : item.id}
                    </span>
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                  {idx < STEPS.length - 1 && (
                    <span
                      className={`hidden sm:block w-3 h-px ${
                        step > item.id ? 'bg-[#00B074]' : 'bg-[#dce8e6]'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ── BALANCED 2-COLUMN BODY ── */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* Left Form Column */}
          <div className="flex-1 lg:overflow-y-auto px-5 sm:px-7 py-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {/* STEP 1: Clinic Profile */}
                {step === 1 && (
                  <div className="space-y-5">
                    <div>
                      <h2 className="text-[19px] font-bold text-[#102f2e] tracking-tight">
                        Clinic profile details
                      </h2>
                      <p className="text-[13px] text-[#708a87] mt-1">
                        Shown on patient confirmations and your public booking link.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-[12px] font-semibold text-[#294c49] mb-1.5">
                          Clinic Name <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Buildings
                            size={16}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8aa09d] pointer-events-none"
                          />
                          <input
                            type="text"
                            maxLength={255}
                            value={clinicName}
                            onChange={(e) => {
                              setClinicName(e.target.value);
                              if (fieldErrors.clinicName) setFieldErrors((p) => ({ ...p, clinicName: '' }));
                            }}
                            placeholder="e.g. Happy Smiles Dental Clinic"
                            className={`w-full h-11 pl-10 pr-3.5 rounded-xl border bg-white text-[13.5px] text-[#102f2e] placeholder:text-[#9cb0ad] focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all ${
                              fieldErrors.clinicName ? 'border-red-400' : 'border-[#dfeae8]'
                            }`}
                          />
                        </div>
                        {fieldErrors.clinicName && (
                          <p className="mt-1 text-[11.5px] text-red-600 font-medium">{fieldErrors.clinicName}</p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[12px] font-semibold text-[#294c49] mb-1.5">
                            Contact Number <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <Phone
                              size={16}
                              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8aa09d] pointer-events-none"
                            />
                            <input
                              type="tel"
                              maxLength={50}
                              value={clinicPhone}
                              onChange={(e) => {
                                setClinicPhone(e.target.value);
                                if (fieldErrors.clinicPhone) setFieldErrors((p) => ({ ...p, clinicPhone: '' }));
                              }}
                              placeholder="e.g. 0917 123 4567"
                              className={`w-full h-11 pl-10 pr-3.5 rounded-xl border bg-white text-[13.5px] text-[#102f2e] placeholder:text-[#9cb0ad] focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all ${
                                fieldErrors.clinicPhone ? 'border-red-400' : 'border-[#dfeae8]'
                              }`}
                            />
                          </div>
                          {fieldErrors.clinicPhone && (
                            <p className="mt-1 text-[11.5px] text-red-600 font-medium">{fieldErrors.clinicPhone}</p>
                          )}
                        </div>

                        <div>
                          <label className="block text-[12px] font-semibold text-[#294c49] mb-1.5">
                            Operating Hours
                          </label>
                          <div className="relative">
                            <Clock
                              size={16}
                              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8aa09d] pointer-events-none"
                            />
                            <input
                              type="text"
                              maxLength={100}
                              value={clinicHours}
                              onChange={(e) => setClinicHours(e.target.value)}
                              placeholder="09:00 AM - 06:00 PM"
                              className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#dfeae8] bg-white text-[13.5px] text-[#102f2e] placeholder:text-[#9cb0ad] focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[12px] font-semibold text-[#294c49] mb-1.5">
                          Clinic Address <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <MapPin
                            size={16}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8aa09d] pointer-events-none"
                          />
                          <input
                            type="text"
                            maxLength={500}
                            value={clinicAddress}
                            onChange={(e) => {
                              setClinicAddress(e.target.value);
                              if (fieldErrors.clinicAddress) setFieldErrors((p) => ({ ...p, clinicAddress: '' }));
                            }}
                            placeholder="Street, Barangay, City"
                            className={`w-full h-11 pl-10 pr-3.5 rounded-xl border bg-white text-[13.5px] text-[#102f2e] placeholder:text-[#9cb0ad] focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all ${
                              fieldErrors.clinicAddress ? 'border-red-400' : 'border-[#dfeae8]'
                            }`}
                          />
                        </div>
                        {fieldErrors.clinicAddress && (
                          <p className="mt-1 text-[11.5px] text-red-600 font-medium">{fieldErrors.clinicAddress}</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 2: Services Catalog */}
                {step === 2 && (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-[19px] font-bold text-[#102f2e] tracking-tight">
                          Starter dental services
                        </h2>
                        <p className="text-[13px] text-[#708a87] mt-1">
                          Pick treatments to add now — edit prices anytime in Settings.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleAllPresets}
                        className="shrink-0 text-[11.5px] font-semibold text-[#004E47] hover:bg-[#edf6f4] border border-[#d6e8e5] px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                      >
                        {allSelected ? 'Clear all' : 'Select all'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {PRESET_TREATMENTS.map((treatment) => {
                        const isSelected = !!selectedPresets[treatment.id];
                        return (
                          <button
                            type="button"
                            key={treatment.id}
                            onClick={() => handleTogglePreset(treatment.id)}
                            className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                              isSelected
                                ? 'border-[#004E47] bg-[#f4faf9] shadow-[0_2px_8px_rgba(0,78,71,0.05)]'
                                : 'border-[#dfeae8] bg-white hover:border-[#b7ceca]'
                            }`}
                          >
                            <div
                              className={`mt-0.5 size-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                                isSelected
                                  ? 'bg-[#004E47] border-[#004E47] text-white'
                                  : 'bg-white border-[#c3d5d2]'
                              }`}
                            >
                              {isSelected && <Check size={11} weight="bold" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[13px] font-semibold text-[#102f2e] truncate">
                                  {treatment.name}
                                </p>
                                <span className="text-[12px] font-bold text-[#004E47] shrink-0">
                                  ₱{treatment.price.toLocaleString()}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#708a87] mt-1 leading-snug line-clamp-1">
                                {treatment.desc}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* STEP 3: Auto-Reply */}
                {step === 3 && (
                  <div className="space-y-4">
                    <div>
                      <h2 className="text-[19px] font-bold text-[#102f2e] tracking-tight">
                        Messenger auto-reply
                      </h2>
                      <p className="text-[13px] text-[#708a87] mt-1">
                        Set the instant greeting sent to patients who message your clinic.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="text-[12px] font-semibold text-[#294c49]">
                            Welcome Greeting
                          </label>
                          <div className="flex items-center gap-1.5">
                            {['{clinic_name}', '{clinic_phone}'].map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setChatbotWelcome((prev) => `${prev} ${tag}`.trim())}
                                className="text-[10.5px] font-mono text-[#004E47] bg-[#f0f7f6] hover:bg-[#e1efed] border border-[#d6e8e5] px-2 py-0.5 rounded-md transition-colors cursor-pointer"
                              >
                                +{tag}
                              </button>
                            ))}
                          </div>
                        </div>
                        <textarea
                          value={chatbotWelcome}
                          onChange={(e) => setChatbotWelcome(e.target.value)}
                          rows={4}
                          maxLength={1000}
                          className="w-full p-3.5 rounded-xl border border-[#dfeae8] bg-white text-[13px] text-[#102f2e] placeholder:text-[#9cb0ad] focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all resize-none leading-relaxed"
                        />
                      </div>

                      <div>
                        <label className="block text-[12px] font-semibold text-[#294c49] mb-1.5">
                          Clinic Notes &amp; Payment Options
                        </label>
                        <textarea
                          value={chatbotInstructions}
                          onChange={(e) => setChatbotInstructions(e.target.value)}
                          rows={3}
                          maxLength={1000}
                          placeholder="e.g. We accept Cash, GCash, and HMO cards."
                          className="w-full p-3.5 rounded-xl border border-[#dfeae8] bg-white text-[13px] text-[#102f2e] placeholder:text-[#9cb0ad] focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all resize-none leading-relaxed"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 4: Channels */}
                {step === 4 && (
                  <div className="space-y-4">
                    <div>
                      <h2 className="text-[19px] font-bold text-[#102f2e] tracking-tight">
                        Connect booking channels
                      </h2>
                      <p className="text-[13px] text-[#708a87] mt-1">
                        Link your Facebook Page now or skip and set it up anytime in Settings.
                      </p>
                    </div>

                    {oauthError && (
                      <div className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-[12.5px] text-red-700">
                        <WarningCircle size={18} weight="fill" className="shrink-0 text-red-500 mt-0.5" />
                        <p>{oauthError}</p>
                      </div>
                    )}

                    {oauthSuccess && (
                      <div className="flex items-start gap-2.5 p-3.5 bg-[#f0f7f6] border border-[#c5e2dd] rounded-xl text-[12.5px] text-[#004E47]">
                        <CheckCircle size={18} weight="fill" className="shrink-0 text-[#00B074] mt-0.5" />
                        <p>{oauthSuccess}</p>
                      </div>
                    )}

                    {selectingFbPage && fbPages.length > 0 && (
                      <div className="space-y-2.5 border border-[#dfeae8] p-4 rounded-xl bg-[#f8fbfb]">
                        <p className="text-[12px] font-semibold text-[#102f2e]">
                          Select Facebook Page to connect
                        </p>
                        <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                          {fbPages.map((page) => (
                            <button
                              type="button"
                              key={page.id}
                              onClick={() => handlePageSelect(page)}
                              disabled={oauthLoading}
                              className="w-full p-3 border border-[#dfeae8] bg-white rounded-xl hover:border-[#004E47] transition-colors text-left flex items-center justify-between cursor-pointer disabled:opacity-50"
                            >
                              <div>
                                <p className="text-[13px] font-semibold text-[#102f2e]">{page.name}</p>
                                <p className="text-[11px] text-[#708a87] font-mono">ID: {page.id}</p>
                              </div>
                              <ArrowRight size={16} className="text-[#004E47]" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-3">
                      {/* Facebook Messenger Card */}
                      <div className="flex items-center justify-between gap-4 p-4 border border-[#dfeae8] rounded-xl bg-white">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="size-10 rounded-xl bg-[#f0f7f6] border border-[#dfeae8] flex items-center justify-center shrink-0">
                            {assets.footerMessenger ? (
                              <img src={assets.footerMessenger} alt="Messenger" className="size-5 object-contain" />
                            ) : (
                              <ChatCircleDots size={20} className="text-[#004E47]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-[#102f2e]">
                              Facebook Messenger AI
                            </p>
                            <p className="text-[12px] text-[#708a87]">
                              Auto-reply to inquiries &amp; capture bookings 24/7.
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleConnectFacebook}
                          disabled={oauthLoading}
                          className={`shrink-0 px-4 py-2 rounded-xl text-[12.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                            fbConnected
                              ? 'bg-[#edf8f4] text-[#008f5d] border border-[#c5ebd9]'
                              : 'bg-[#004E47] text-white hover:bg-[#003a35]'
                          }`}
                        >
                          {oauthLoading ? 'Connecting...' : fbConnected ? 'Connected' : 'Connect'}
                        </button>
                      </div>

                      {/* Automated Email Reminders Status Card */}
                      <div className="flex items-center justify-between gap-4 p-4 border border-[#e6efed] rounded-xl bg-[#f8fbfb]">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="size-10 rounded-xl bg-white border border-[#dfeae8] text-[#004E47] flex items-center justify-center shrink-0">
                            <EnvelopeSimple size={20} weight="duotone" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-[#102f2e]">
                              Email Confirmations &amp; Reminders
                            </p>
                            <p className="text-[12px] text-[#708a87]">
                              Automatically enabled for patient bookings.
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#008f5d] bg-[#e6f7f0] border border-[#c5ebd9] px-2.5 py-1 rounded-full">
                          <span className="size-1.5 rounded-full bg-[#00B074]" />
                          Ready
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Live Preview Column */}
          <div className="lg:w-[340px] shrink-0 bg-[#f4f8f7] border-t lg:border-t-0 lg:border-l border-[#e6efed] p-5 sm:p-6 flex flex-col justify-between gap-4 lg:overflow-y-auto">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#708a87]">
                  {step <= 2 ? 'Live Clinic Card' : 'Messenger Preview'}
                </span>
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#008f5d]">
                  <span className="size-1.5 rounded-full bg-[#00B074]" />
                  Live
                </span>
              </div>

              {step <= 2 ? (
                <div className="bg-white border border-[#dfeae8] rounded-xl p-4 space-y-3.5 shadow-[0_2px_10px_rgba(16,47,46,0.04)]">
                  <div className="flex items-center gap-3 pb-3 border-b border-[#edf3f2]">
                    <div className="size-10 rounded-xl bg-[#004E47] text-white font-bold text-[15px] flex items-center justify-center shrink-0">
                      {clinicInitial}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-bold text-[#102f2e] truncate">
                        {clinicName.trim() || 'Your Dental Clinic'}
                      </p>
                      <p className="text-[11px] text-[#708a87] truncate">
                        {clinicHours.trim() || 'Operating hours not set'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 text-[12px]">
                    <div className="flex items-center gap-2 text-[#4a5c59]">
                      <Phone size={14} className="text-[#708a87] shrink-0" />
                      <span className="truncate">{clinicPhone.trim() || 'No contact number yet'}</span>
                    </div>
                    <div className="flex items-start gap-2 text-[#4a5c59]">
                      <MapPin size={14} className="text-[#708a87] shrink-0 mt-0.5" />
                      <span className="leading-snug line-clamp-2">{clinicAddress.trim() || 'No address yet'}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#edf3f2]">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-semibold text-[#708a87]">Selected Services</span>
                      <span className="text-[11px] font-bold text-[#004E47] bg-[#f0f7f6] px-2 py-0.5 rounded-md">
                        {selectedTreatmentsList.length}
                      </span>
                    </div>
                    {selectedTreatmentsList.length > 0 ? (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {selectedTreatmentsList.map((item) => (
                          <div key={item.id} className="flex items-center justify-between text-[11.5px]">
                            <span className="text-[#294c49] truncate pr-2">{item.name}</span>
                            <span className="font-semibold text-[#102f2e] shrink-0">
                              ₱{item.price.toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11.5px] text-[#8aa09d]">No starter services selected.</p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-[#dfeae8] rounded-xl overflow-hidden shadow-[0_2px_10px_rgba(16,47,46,0.04)] flex flex-col">
                  <div className="px-3.5 py-2.5 border-b border-[#edf3f2] flex items-center gap-2.5 bg-[#fbfdfd]">
                    <div className="size-8 rounded-lg bg-[#004E47] text-white font-bold text-[12px] flex items-center justify-center shrink-0">
                      {clinicInitial}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-[#102f2e] truncate">
                        {clinicName.trim() || 'Your Dental Clinic'}
                      </p>
                      <p className="text-[10.5px] text-[#00B074] font-medium">
                        Automated assistant
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 space-y-2.5 bg-[#f8fbfb] min-h-[230px] flex flex-col justify-end">
                    <div className="self-end bg-[#004E47] text-white rounded-2xl rounded-tr-xs px-3 py-1.5 text-[11.5px] max-w-[82%]">
                      Get started
                    </div>

                    <div className="self-start bg-white border border-[#dfeae8] text-[#102f2e] rounded-2xl rounded-tl-xs px-3 py-2 text-[11.5px] max-w-[92%] whitespace-pre-wrap leading-relaxed">
                      {parsePreview(chatbotWelcome)}
                    </div>

                    {chatbotInstructions.trim() && (
                      <div className="self-start bg-white border border-[#dfeae8] border-l-2 border-l-[#00B074] text-[#294c49] rounded-xl px-3 py-2 text-[11px] max-w-[92%] whitespace-pre-wrap leading-relaxed">
                        <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#004E47] mb-0.5">
                          Clinic Note
                        </span>
                        {parsePreview(chatbotInstructions)}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <div className="py-1.5 px-2 border border-[#004E47]/25 bg-[#f0f7f6] text-[#004E47] text-[11px] font-semibold rounded-lg text-center">
                        Book Now
                      </div>
                      <div className="py-1.5 px-2 border border-[#dfeae8] bg-white text-[#4a5c59] text-[11px] font-semibold rounded-lg text-center">
                        Clinic Info
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-white border border-[#dfeae8] flex items-center gap-2.5">
              <Sparkle size={16} weight="duotone" className="text-[#004E47] shrink-0" />
              <p className="text-[11.5px] text-[#5c7572] leading-snug">
                You can update any of these anytime under <strong>Clinic Settings</strong>.
              </p>
            </div>
          </div>
        </div>

        {/* ── UNIFIED FULL-WIDTH STICKY FOOTER ── */}
        <div className="px-5 sm:px-7 py-3.5 border-t border-[#e6efed] bg-white shrink-0 flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={handlePrevStep}
              disabled={isSaving}
              className="flex items-center gap-1.5 px-4 py-2 border border-[#dfeae8] bg-white text-[#294c49] rounded-xl text-[13px] font-semibold hover:bg-[#f4f8f7] transition-colors cursor-pointer disabled:opacity-50"
            >
              <ArrowLeft size={14} weight="bold" />
              <span>Back</span>
            </button>
          ) : (
            <span className="text-[12px] text-[#7d9290] hidden sm:inline">
              Step 1 of 4 · Takes less than 2 minutes
            </span>
          )}

          <div className="flex items-center gap-2 ml-auto">
            {step < 4 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="flex items-center gap-1.5 px-5 py-2.5 bg-[#004E47] hover:bg-[#003a35] text-white rounded-xl text-[13px] font-semibold transition-colors cursor-pointer shadow-[0_4px_12px_rgba(0,78,71,0.16)]"
              >
                <span>Continue</span>
                <ArrowRight size={14} weight="bold" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCompleteSetup}
                disabled={isSaving}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#00B074] hover:bg-[#009b66] text-white rounded-xl text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-60 shadow-[0_4px_14px_rgba(0,176,116,0.24)]"
              >
                {isSaving ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Saving setup...</span>
                  </>
                ) : (
                  <>
                    <span>Finish Setup</span>
                    <CheckCircle size={16} weight="fill" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
