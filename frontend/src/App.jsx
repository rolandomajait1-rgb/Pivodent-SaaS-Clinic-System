import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Sidebar from './components/layout/Sidebar';
import ErrorBoundary from './components/common/ErrorBoundary';
import { logout, verifyEmail, resetPassword, acceptInvite, checkInviteToken, getMe, getPlatformAnnouncements } from './api';
import { resolveApiOrigin } from './api/client';
import { NotificationProvider, useNotifications } from './context/NotificationContext';
import ConfirmModal from './components/ui/ConfirmModal';
import assets from './assets';
import { getRoleConfig, normalizeRoleKey } from './utils/permissions';
import { noCopyPasteProps } from './utils/clipboardGuard';
import { safeStorageGet, safeStorageSet, clearStorageByPrefix } from './utils/storage';
import { getTourStorageKey } from './components/onboarding/tourSteps';
import { CreditCard, SignOut, Eye, EyeSlash, ShieldCheck, CheckCircle, User, Compass, Question } from '@phosphor-icons/react';

const LandingPage = lazy(() => import('./pages/landing/LandingPage'));
const LegalPage = lazy(() => import('./pages/legal/LegalPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const SuperadminDashboard = lazy(() => import('./pages/superadmin/SuperadminDashboard'));
const PublicBookingPortal = lazy(() => import('./pages/booking/PublicBookingPortal'));
const OnboardingWizard = lazy(() => import('./pages/onboarding/OnboardingWizard'));
const DashboardOverview = lazy(() => import('./pages/dashboard/DashboardOverview'));
const ScheduleCalendar = lazy(() => import('./pages/dashboard/ScheduleCalendar'));
const PatientRecords = lazy(() => import('./pages/dashboard/PatientRecords'));
const ReportsAnalytics = lazy(() => import('./pages/dashboard/ReportsAnalytics'));
const StaffUsers = lazy(() => import('./pages/dashboard/StaffUsers'));
const MessengerInbox = lazy(() => import('./pages/dashboard/MessengerInbox'));
const ClinicSettings = lazy(() => import('./pages/dashboard/settings/ClinicSettings'));
const SubscriptionBilling = lazy(() => import('./pages/dashboard/SubscriptionBilling'));
const ProfilePage = lazy(() => import('./pages/dashboard/ProfilePage'));
const NotificationCenter = lazy(() => import('./components/layout/NotificationCenter'));
const SystemTourGuide = lazy(() => import('./components/onboarding/SystemTourGuide'));

let backendWarmupTriggered = false;

function RouteLoader() {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#f3f8f7] gap-3">
      <div className="h-9 w-9 rounded-full border-3 border-[#d6e6e4] border-t-[#1a8a7a] animate-spin" />
      <span className="text-xs font-medium text-[#5c7876]">Loading Pivodent...</span>
    </div>
  );
}

function TabLoader() {
  return (
    <div className="flex-1 w-full min-h-[260px] flex flex-col items-center justify-center gap-2.5 py-12">
      <div className="h-7 w-7 rounded-full border-3 border-[#d6e6e4] border-t-[#1a8a7a] animate-spin" />
      <span className="text-xs font-medium text-[#5c7876]">Loading view...</span>
    </div>
  );
}

function getInitialResetState() {
  if (typeof window === 'undefined') {
    return { token: '', email: '', show: false };
  }
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  const emailParam = params.get('email');
  const path = window.location.pathname;
  if (token && (path.startsWith('/reset-password') || params.get('type') === 'reset')) {
    return { token, email: emailParam || '', show: true };
  }
  return { token: '', email: '', show: false };
}


const NAV_ITEMS = [
  { id: 'overview',  label: 'Dashboard',           icon: assets.figmaNavDashboard },
  { id: 'inbox',     label: 'Messenger Inbox',     icon: assets.figmaSettingsChannels },
  { id: 'schedule',  label: 'Appointments',        icon: assets.figmaNavAppointments },
  { id: 'patients',  label: 'Patients',            icon: assets.figmaNavPatients },
  { id: 'reports',   label: 'Reports & Analytics', icon: assets.figmaNavReports },
  { id: 'staff',     label: 'Access Control',      icon: assets.figmaNavAccess },
  { id: 'settings',  label: 'Clinic Settings',     icon: assets.figmaNavSettings },
];

function hasInitialVerifyEmailToken() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  const path = window.location.pathname;
  return Boolean(token && (path.startsWith('/verify-email') || params.get('type') === 'verify-email'));
}

const processedVerificationTokens = new Set();

export function AppContent() {
  const { unreadCount, showToast } = useNotifications();
  const [showNotifications, setShowNotifications] = useState(false);
  const [isVerifyingEmail, setIsVerifyingEmail] = useState(() => hasInitialVerifyEmailToken());
  const [showVerifiedSuccessModal, setShowVerifiedSuccessModal] = useState(false);
  const [verifyErrorModal, setVerifyErrorModal] = useState('');

  /* Staff Invite Detector States */
  const [showInviteModal, setShowInviteModal]   = useState(false);
  const [inviteToken, setInviteToken]           = useState('');
  const [inviteRole, setInviteRole]             = useState('');
  const [inviteClinicName, setInviteClinicName] = useState('');
  const [inviteUserName, setInviteUserName]     = useState('');
  const [invitePassword, setInvitePassword]     = useState('');
  const [inviteConfirm, setInviteConfirm]       = useState('');
  const [showInvitePass, setShowInvitePass]     = useState(false);
  const [inviteLoading, setInviteLoading]       = useState(false);
  const [inviteError, setInviteError]           = useState('');

  /* Reset Password Detector States */
  const [initialReset] = useState(() => getInitialResetState());
  const [showResetModal, setShowResetModal]         = useState(initialReset.show);
  const [resetToken]                                = useState(initialReset.token);
  const [resetEmail]                                = useState(initialReset.email);
  const [resetPasswordVal, setResetPasswordVal]     = useState('');
  const [resetConfirmVal, setResetConfirmVal]       = useState('');
  const [showResetPassword, setShowResetPassword]   = useState(false);
  const [resetLoading, setResetLoading]             = useState(false);
  const [resetError, setResetError]                 = useState('');

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('theme') || 'light';
  });

  const resolveViewFromPath = (pathname) => {
    const p = String(pathname || '/').replace(/\/+$/, '') || '/';
    if (p === '/privacy-policy' || p === '/privacy') {
      return 'privacy-policy';
    }
    if (p === '/terms-of-service' || p === '/terms') {
      return 'terms-of-service';
    }
    if (p === '/superadmin' || p.startsWith('/superadmin/')) {
      return 'superadmin';
    }
    if (p === '/book' || p.startsWith('/book/')) {
      return 'public-booking';
    }
    const token = localStorage.getItem('token');
    const saved = localStorage.getItem('user');
    const isAuth = Boolean(token && saved);
    if (p === '/login') {
      return isAuth ? 'dashboard' : 'login';
    }
    if (p === '/register') {
      return isAuth ? 'dashboard' : 'register';
    }
    if (p === '/dashboard') {
      return isAuth ? 'dashboard' : 'login';
    }
    if (p === '/' || p === '/accept-invite' || p === '/reset-password' || p === '/verify-email') {
      return isAuth ? 'dashboard' : 'landing';
    }
    return 'not-found';
  };

  const [view, setView] = useState(() => resolveViewFromPath(window.location.pathname));

  const navigateToView = useCallback((nextView) => {
    const pathMap = {
      landing: '/',
      login: '/login',
      register: '/register',
      dashboard: '/dashboard',
      'privacy-policy': '/privacy-policy',
      'terms-of-service': '/terms-of-service',
    };
    const targetPath = pathMap[nextView];
    if (targetPath && window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setView(nextView);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setView(resolveViewFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (view !== 'landing' && view !== 'privacy-policy' && view !== 'terms-of-service' && theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme, view]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };
  const [user, setUser] = useState(() => safeStorageGet('user', null));
  const [clinic, setClinic] = useState(() => safeStorageGet('clinic', null));
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('code') && params.has('state')) {
      return 'settings';
    }
    return 'overview';
  });
  const [settingsResetKey, setSettingsResetKey] = useState(0);
  const [settingsSubTab, setSettingsSubTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('code') && params.has('state')) {
      return 'commu';
    }
    return 'general';
  });
  const [showAccountDropdown, setShowAccountDropdown] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showTourGuide, setShowTourGuide] = useState(false);
  const [platformAnnouncements, setPlatformAnnouncements] = useState([]);
  const [dismissedAnnouncementIds, setDismissedAnnouncementIds] = useState(() =>
    safeStorageGet('dismissed_platform_announcements', [])
  );
  const [headerSlideIndex, setHeaderSlideIndex] = useState(0);
  const [isHeaderPaused, setIsHeaderPaused] = useState(false);
  const [showWizard, setShowWizard] = useState(() => {
    const parsedUser = safeStorageGet('user', null);
    const parsedClinic = safeStorageGet('clinic', null);
    if (!parsedClinic || !parsedUser) return false;
    if (normalizeRoleKey(parsedUser?.role_display || parsedUser?.role) !== 'owner') return false;
    const completed = localStorage.getItem(`onboarding_completed_${parsedClinic?.id}`);
    if (completed === 'true') return false;
    const hasSetup = parsedClinic?.notification_settings?.chatbot_welcome_template;
    return !hasSetup;
  });

  const roleConfig = getRoleConfig(user);
  const visibleNavItems = NAV_ITEMS.filter((item) => roleConfig.allowedTabs.includes(item.id));
  const effectiveActiveTab =
    activeTab === 'queue' ||
    activeTab === 'profile' ||
    (activeTab === 'subscription' && roleConfig.canManageSubscription) ||
    roleConfig.allowedTabs.includes(activeTab)
      ? activeTab
      : 'overview';

  const handleUserUpdate = useCallback((updatedUser) => {
    setUser(updatedUser);
    safeStorageSet('user', updatedUser);
  }, []);

  const handleClinicUpdate = useCallback((updatedClinic) => {
    setClinic(updatedClinic);
    safeStorageSet('clinic', updatedClinic);
  }, []);

  useEffect(() => {
    if (view !== 'dashboard' || !user) return undefined;
    let cancelled = false;
    getPlatformAnnouncements()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) {
          setPlatformAnnouncements(list);
        }
      })
      .catch(() => {
        // Non-critical platform announcement fetch
      });
    return () => {
      cancelled = true;
    };
  }, [view, user]);

  const handleDismissAnnouncement = useCallback((id) => {
    setDismissedAnnouncementIds((prev) => {
      const next = Array.from(new Set([...(Array.isArray(prev) ? prev : []), id]));
      safeStorageSet('dismissed_platform_announcements', next);
      return next;
    });
  }, []);

  const refreshClinicSession = useCallback(async () => {
    try {
      const meData = await getMe();
      if (meData?.user) handleUserUpdate(meData.user);
      if (meData?.clinic) handleClinicUpdate(meData.clinic);
    } catch {
      // Non-critical session refresh
    }
  }, [handleUserUpdate, handleClinicUpdate]);

  const subscriptionReminder = (() => {
    if (!roleConfig.canManageSubscription || !clinic) return null;
    const sub = clinic.subscription;
    const clinicStatus = String(clinic.status || '').toLowerCase();
    const subStatus = String(sub?.status || '').toLowerCase();
    const isTrial = clinicStatus === 'trial' || subStatus === 'trial';
    const planName = sub?.plan?.plan_name || user?.stats?.plan_name || 'Free Trial';

    const formatDate = (raw) => {
      if (!raw) return '';
      const d = new Date(`${String(raw).slice(0, 10)}T00:00:00`);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const computeDaysUntil = (raw) => {
      if (!raw) return null;
      const d = new Date(`${String(raw).slice(0, 10)}T00:00:00`);
      if (Number.isNaN(d.getTime())) return null;
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      return Math.max(0, Math.round((d.getTime() - todayStart.getTime()) / 86400000));
    };

    if (isTrial) {
      const daysLeft = computeDaysUntil(sub?.trial_ends_at);
      const endDateFormatted = formatDate(sub?.trial_ends_at);
      const isUrgent = daysLeft !== null && daysLeft <= 1;
      const isWarning = daysLeft !== null && daysLeft > 1 && daysLeft <= 7;

      const title =
        daysLeft === 0
          ? `${planName} ends today`
          : daysLeft !== null
            ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} left on ${planName}`
            : `Active ${planName}`;

      const subtitle =
        daysLeft === 0
          ? 'Upgrade your plan or contact Pivodent support to avoid interruption.'
          : endDateFormatted
            ? `Ends ${endDateFormatted} · Upgrade anytime to keep uninterrupted access.`
            : 'Explore subscription plans to unlock full clinic features.';

      return {
        tone: isUrgent ? 'danger' : isWarning ? 'warning' : 'teal',
        badge: isUrgent ? 'TRIAL ENDING' : isWarning ? 'EXPIRING SOON' : 'FREE TRIAL',
        title,
        subtitle,
        actionLabel: 'View Plans',
      };
    }

    // Active / paid subscription reminder for Clinic Owner
    const renewalRaw = sub?.next_billing_date || sub?.end_date;
    const renewalDays = computeDaysUntil(renewalRaw);
    const renewalFormatted = formatDate(renewalRaw);
    const isRenewingSoon = renewalDays !== null && renewalDays <= 7;

    return {
      tone: isRenewingSoon ? 'warning' : 'teal',
      badge: isRenewingSoon ? 'RENEWAL SOON' : 'SUBSCRIPTION',
      title: `${planName} Plan · Active`,
      subtitle: renewalFormatted
        ? `Renews on ${renewalFormatted}${renewalDays !== null ? ` (${renewalDays}d remaining)` : ''} · Manage your plan & limits anytime.`
        : 'Your clinic workspace subscription is active · View plan details anytime.',
      actionLabel: 'Manage Plan',
    };
  })();

  const overviewHeaderSlides = (() => {
    const hr = new Date().getHours();
    const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const first = user?.name ? user.name.replace(/^Dr\.\s*/i, '').split(' ')[0] : 'Doctor';
    const greetingSubtitle =
      roleConfig.roleKey === 'assistant'
        ? 'Move patients through today’s visit as they arrive.'
        : roleConfig.roleKey === 'dentist'
          ? 'Here’s your schedule and treatment workload at a glance.'
          : `Here’s what’s happening at ${clinic?.clinic_name || 'your clinic'} today.`;

    const slides = [
      {
        id: 'greeting',
        tone: 'default',
        badge: null,
        title: `${greet}, ${first}!`,
        subtitle: greetingSubtitle,
      },
    ];

    if (subscriptionReminder) {
      slides.push({
        id: 'subscription-reminder',
        tone: subscriptionReminder.tone,
        badge: subscriptionReminder.badge,
        title: subscriptionReminder.title,
        subtitle: subscriptionReminder.subtitle,
        actionLabel: subscriptionReminder.actionLabel,
        onAction: () => {
          setSelectedPatient(null);
          setActiveTab('subscription');
        },
      });
    }

    platformAnnouncements
      .filter((ann) => ann.type !== 'maintenance' && !dismissedAnnouncementIds.includes(ann.id))
      .forEach((ann) => {
        slides.push({
          id: `ann-${ann.id}`,
          tone: ann.type === 'warning' ? 'warning' : 'teal',
          badge: ann.type === 'warning' ? 'NOTICE' : 'ANNOUNCEMENT',
          title: ann.title,
          subtitle: ann.message,
        });
      });

    return slides;
  })();

  const activeOverviewSlide =
    overviewHeaderSlides[headerSlideIndex % Math.max(1, overviewHeaderSlides.length)] || overviewHeaderSlides[0];

  useEffect(() => {
    if (view !== 'dashboard' || effectiveActiveTab !== 'overview' || overviewHeaderSlides.length <= 1 || isHeaderPaused) {
      return undefined;
    }
    const timer = setInterval(() => {
      setHeaderSlideIndex((prev) => (prev + 1) % overviewHeaderSlides.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [view, effectiveActiveTab, overviewHeaderSlides.length, isHeaderPaused]);

  const handleLoginSuccess = useCallback((data) => {
    const nextUser = data?.user || null;
    const nextClinic = data?.clinic || null;
    setUser(nextUser);
    setClinic(nextClinic);
    safeStorageSet('user', nextUser);
    safeStorageSet('clinic', nextClinic);
    if (data?.token) {
      safeStorageSet('token', data.token);
    }

    // Check if new clinic needs onboarding (only clinic owners)
    const isOwner = normalizeRoleKey(nextUser?.role_display || nextUser?.role) === 'owner';
    const completed = nextClinic?.id
      ? localStorage.getItem(`onboarding_completed_${nextClinic.id}`)
      : null;
    const hasSetup = nextClinic?.notification_settings?.chatbot_welcome_template;
    if (isOwner && completed !== 'true' && !hasSetup) {
      setShowWizard(true);
    } else {
      setShowWizard(false);
    }

    navigateToView('dashboard');
  }, [navigateToView]);

  /* Auto-launch Interactive System Tour Guide for new users once setup/auth modals finish */
  useEffect(() => {
    if (
      view !== 'dashboard' ||
      !user ||
      showWizard ||
      showVerifiedSuccessModal ||
      showInviteModal ||
      showResetModal ||
      showTourGuide
    ) {
      return undefined;
    }

    const tourKey = getTourStorageKey(user);
    const hasSeenTour = localStorage.getItem(tourKey) === 'true';
    if (hasSeenTour) return undefined;

    const timer = setTimeout(() => {
      setShowTourGuide(true);
    }, 450);

    return () => clearTimeout(timer);
  }, [
    view,
    user,
    showWizard,
    showVerifiedSuccessModal,
    showInviteModal,
    showResetModal,
    showTourGuide,
  ]);

  const handleCloseTourGuide = useCallback(() => {
    if (user) {
      safeStorageSet(getTourStorageKey(user), 'true');
    }
    setShowTourGuide(false);
  }, [user]);

  const handleOpenTourGuide = useCallback(() => {
    setShowNotifications(false);
    setShowAccountDropdown(false);
    setIsMobileMenuOpen(false);
    setSelectedPatient(null);
    setShowTourGuide(true);
  }, []);

  const handleTourNavigateTab = useCallback((tab) => {
    setSelectedPatient(null);
    if (tab === 'settings') {
      setSettingsSubTab('general');
    }
    setActiveTab(tab);
  }, []);

  /* Global Unauthorized Listener (triggered on 401 token revocation/user deletion) */
  useEffect(() => {
    const handleUnauthorizedEvent = (e) => {
      const msg = e?.detail?.message || 'Your account has been deactivated or removed by the clinic administrator.';
      setShowTourGuide(false);
      setUser(null);
      setClinic(null);
      localStorage.removeItem('user');
      localStorage.removeItem('clinic');
      localStorage.removeItem('token');
      clearStorageByPrefix('patient_treatment_notes_');
      navigateToView('landing');
      showToast(msg, 'error');
    };

    window.addEventListener('pivodent:unauthorized', handleUnauthorizedEvent);
    return () => window.removeEventListener('pivodent:unauthorized', handleUnauthorizedEvent);
  }, [showToast, navigateToView]);

  /* Silent backend warm-up ping on public entry screens to minimize Render cold-start latency */
  useEffect(() => {
    if (backendWarmupTriggered) return;
    if (view !== 'landing' && view !== 'login' && view !== 'register') return;
    const origin = resolveApiOrigin();
    if (!origin || !origin.startsWith('http')) return;
    backendWarmupTriggered = true;
    fetch(`${origin}/up`, { mode: 'no-cors', cache: 'no-store' }).catch(() => {
      // Non-critical warmup ping
    });
  }, [view]);

  /* Session Heartbeat & Verification (Dashboard Only: Mount, Throttled Focus, and 60s Interval) */
  const heartbeatInFlightRef = useRef(false);
  const lastHeartbeatAtRef = useRef(0);

  useEffect(() => {
    if (view !== 'dashboard') return undefined;
    const token = localStorage.getItem('token');
    if (!token) return undefined;

    let isMounted = true;
    let activeController = null;

    const verifyActiveSession = async (force = false) => {
      if (!localStorage.getItem('token') || heartbeatInFlightRef.current) return;
      if (!force && typeof document !== 'undefined' && document.hidden) return;
      const nowMs = Date.now();
      if (!force && nowMs - lastHeartbeatAtRef.current < 20000) return;

      heartbeatInFlightRef.current = true;
      lastHeartbeatAtRef.current = nowMs;
      const controller = new AbortController();
      activeController = controller;

      try {
        const res = await getMe({ signal: controller.signal });
        if (isMounted && !controller.signal.aborted && res && res.user) {
          // Sync any updated staff status or permissions
          setUser((prev) => {
            const merged = prev ? { ...prev, ...res.user } : res.user;
            safeStorageSet('user', merged);
            return merged;
          });
          if (res.clinic) {
            setClinic((prev) => {
              const merged = prev ? { ...prev, ...res.clinic } : res.clinic;
              safeStorageSet('clinic', merged);
              return merged;
            });
          }
        }
      } catch (err) {
        if (!isMounted || err?.name === 'AbortError' || controller.signal.aborted) {
          return;
        }
        // Only force logout on explicit auth failure (401/403), never on transient network errors or 502/timeouts
        if (err?.status === 401 || err?.status === 403) {
          console.warn('Session verification unauthorized:', err);
          // For 401, apiFetch already dispatches pivodent:unauthorized and clears token; avoid duplicate toast
          const stillHasToken = Boolean(localStorage.getItem('token'));
          if (err?.status === 403 || stillHasToken) {
            setShowTourGuide(false);
            setUser(null);
            setClinic(null);
            localStorage.removeItem('user');
            localStorage.removeItem('clinic');
            localStorage.removeItem('token');
            clearStorageByPrefix('patient_treatment_notes_');
            navigateToView('landing');
            showToast(err.message || 'Your access has been revoked or expired.', 'error');
          }
        } else {
          console.warn('Transient session heartbeat error (ignored):', err?.message || err);
        }
      } finally {
        heartbeatInFlightRef.current = false;
        if (activeController === controller) {
          activeController = null;
        }
      }
    };

    // Immediate check on mount
    verifyActiveSession(true);

    // Throttled check whenever tab is refocused
    const handleFocus = () => {
      verifyActiveSession(false);
    };
    window.addEventListener('focus', handleFocus);

    // Heartbeat check every 60s when tab is active on dashboard
    const interval = setInterval(() => {
      if (localStorage.getItem('token')) {
        verifyActiveSession(false);
      }
    }, 60000);

    return () => {
      isMounted = false;
      heartbeatInFlightRef.current = false;
      activeController?.abort();
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, [showToast, view, navigateToView]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const path = window.location.pathname;

    if (token) {
      if (path.startsWith('/accept-invite') || params.get('type') === 'invite') {
        const roleParam = params.get('role') || 'Staff';
        const clinicParam = params.get('clinic') || 'Pivodent Dental Clinic';
        const nameParam = params.get('name') || '';

        // Immediately clean URL so refreshing the browser never re-opens the password setup modal
        window.history.replaceState({}, document.title, '/');

        checkInviteToken(token)
          .then((res) => {
            if (res && res.valid) {
              setInviteToken(token);
              setInviteRole(res.role || roleParam);
              setInviteClinicName(clinicParam);
              setInviteUserName(res.name || nameParam);
              setShowInviteModal(true);
            } else {
              setShowInviteModal(false);
              setInviteToken('');
              if (!localStorage.getItem('token')) {
                navigateToView('login');
              }
              showToast(
                res?.message || 'This invitation has already been activated. Please sign in with your password.',
                'info'
              );
            }
          })
          .catch(() => {
            setShowInviteModal(false);
            setInviteToken('');
          });
      } else if (path.startsWith('/reset-password') || params.get('type') === 'reset') {
        window.history.replaceState({}, document.title, '/');
      } else if (path.startsWith('/verify-email') || params.get('type') === 'verify-email') {
        if (processedVerificationTokens.has(token)) return;
        processedVerificationTokens.add(token);
        window.history.replaceState({}, document.title, window.location.pathname.startsWith('/verify-email') ? '/' : window.location.pathname);
        verifyEmail(token)
          .then((data) => {
            handleLoginSuccess(data);
            setShowVerifiedSuccessModal(true);
            showToast(data?.message || 'Email verified successfully! Welcome to Pivodent.', 'success');
          })
          .catch((err) => {
            setVerifyErrorModal(err.message || 'The email verification link is invalid or has expired.');
            showToast(err.message || 'Verification failed.', 'error');
          })
          .finally(() => {
            setIsVerifyingEmail(false);
          });
      }
    }
  }, [showToast, handleLoginSuccess, navigateToView]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      setShowTourGuide(false);
      setUser(null);
      setClinic(null);
      localStorage.removeItem('user');
      localStorage.removeItem('clinic');
      localStorage.removeItem('token');
      clearStorageByPrefix('patient_treatment_notes_');
      window.dispatchEvent(new CustomEvent('pivodent:logout'));
      navigateToView('landing');
    }
  };

  const triggerLogout = () => {
    setShowLogoutConfirm(true);
  };

  const renderTabContent = () => {
    const safeTab = effectiveActiveTab;

    switch (safeTab) {
      case 'overview':
        return (
          <DashboardOverview 
            clinic={clinic}
            setActiveTab={setActiveTab}
            user={user}
            onOpenPatientProfile={(patient) => {
              if (!patient) return;
              setSelectedPatient(patient);
              setActiveTab('patients');
            }}
          />
        );
      case 'inbox':
        return (
          <MessengerInbox
            clinic={clinic}
            setActiveTab={setActiveTab}
          />
        );
      case 'schedule':
        return <ScheduleCalendar />;
      case 'patients':
        return (
          <PatientRecords 
            clinicId={clinic?.id} 
            user={user}
            selectedPatient={selectedPatient}
            setSelectedPatient={setSelectedPatient}
          />
        );
      case 'reports':
        return (
          <ReportsAnalytics 
            clinicId={clinic?.id} 
            user={user}
          />
        );
      case 'staff':
        return (
          <StaffUsers 
            clinicId={clinic?.id} 
            user={user}
            onUserUpdate={handleUserUpdate}
          />
        );
      case 'settings':
        return (
          <ClinicSettings 
            key={settingsResetKey}
            clinicId={clinic?.id}
            onSubTabChange={setSettingsSubTab}
            onClinicUpdate={handleClinicUpdate}
            onLaunchWizard={() => {
              setShowTourGuide(false);
              sessionStorage.setItem('onboarding_step', '1');
              setShowWizard(true);
            }}
          />
        );
      case 'subscription':
        return (
          <SubscriptionBilling onSubscriptionUpdated={refreshClinicSession} />
        );
      case 'profile':
        return (
          <ProfilePage
            user={user}
            clinic={clinic}
            onUserUpdate={handleUserUpdate}
            onClinicUpdate={handleClinicUpdate}
          />
        );
      default:
        return (
          <div className="p-8 text-center text-slate-400">
            <h3 className="text-xl font-bold">Tab not found</h3>
          </div>
        );
    }
  };

  const getSettingsHeaderCopy = () => {
    switch (settingsSubTab) {
      case 'cancel':
        return {
          title: 'Appointment Policies',
          subtitle: 'Configure appointment rules, cancellation settings, and patient attendance policies.',
        };
      case 'services':
        return {
          title: 'Dental Services and Pricing',
          subtitle: 'Maintain your service list and keep treatment prices up to date.',
        };
      default:
        return {
          title: 'Clinic Profile and Information',
          subtitle: 'Manage how your clinic appears and how appointments are handled.',
        };
    }
  };

  const getPageHeaderTitle = () => {
    switch (activeTab) {
      case 'overview': return 'Overview Dashboard';
      case 'schedule': return 'Appointments';
      case 'queue': return 'Queue Console';
      case 'patients': return 'Patients';
      case 'reports': return 'Reports & Analytics';
      case 'staff': return 'Users';
      case 'settings': return getSettingsHeaderCopy().title;
      case 'subscription': return 'Subscription';
      case 'profile': return 'My Profile';
      default: return 'Dashboard';
    }
  };

  const renderModals = () => (
    <>
      {/* EMAIL VERIFICATION LOADING MODAL */}
      {isVerifyingEmail && (
        <div
          className="fixed inset-0 z-[100] backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-4"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        >
          <div className="bg-white border border-[#dfeae8] rounded-[14px] p-[28px] max-w-[380px] w-full shadow-[0px_22px_60px_0px_rgba(23,61,57,0.25)] flex flex-col items-center text-center gap-3">
            <div className="h-9 w-9 rounded-full border-3 border-[#d6e6e4] border-t-[#1a8a7a] animate-spin" />
            <h3 className="text-[#102f2e] text-[17px] font-semibold">
              Verifying your email...
            </h3>
            <p className="text-[#607a77] text-[12.5px] leading-[18px]">
              Please wait while we activate your Pivodent clinic workspace.
            </p>
          </div>
        </div>
      )}

      {/* EMAIL VERIFICATION SUCCESS MODAL (PIVODENT DESIGN) */}
      {showVerifiedSuccessModal && (
        <div
          className="fixed inset-0 z-[100] backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-4 animate-in fade-in duration-200"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        >
          <div className="bg-white border border-[#dfeae8] rounded-[14px] p-[28px] max-w-[440px] w-full shadow-[0px_22px_60px_0px_rgba(23,61,57,0.25)] relative flex flex-col">
            <button
              type="button"
              onClick={() => setShowVerifiedSuccessModal(false)}
              className="absolute right-[18px] top-[14px] text-[#839896] hover:text-[#102f2e] text-[28px] leading-[28px] cursor-pointer transition-colors"
              aria-label="Close"
            >
              ×
            </button>

            <div className="flex items-center gap-[14px] pr-6">
              <div className="bg-[#eef8f7] border border-[#cde2df] rounded-[10px] size-[44px] flex items-center justify-center shrink-0 text-[#00B074]">
                <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                  verified
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[#1a8a7a] text-[9.5px] font-bold tracking-[1.15px] uppercase leading-[14px]">
                  Email Verified
                </span>
                <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[26px] pt-[1px]">
                  Your account is active
                </h3>
              </div>
            </div>

            <div className="mt-[18px] bg-[#f2f8f7] border border-[#dfeae8] rounded-[10px] p-[14px] text-[#315451] text-[12.5px] leading-[19px]">
              Your email address has been confirmed and your Pivodent clinic workspace is ready to use.
            </div>

            <button
              type="button"
              onClick={() => setShowVerifiedSuccessModal(false)}
              className="mt-[20px] w-full h-[42px] bg-[#004E47] hover:bg-[#003b36] text-white rounded-[9px] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_2px_8px_rgba(0,78,71,0.18)]"
            >
              <span>Continue to Dashboard</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>
        </div>
      )}

      {/* VERIFY ERROR MODAL (PIVODENT DESIGN) */}
      {verifyErrorModal && (
        <div
          className="fixed inset-0 z-[100] backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-4 animate-in fade-in duration-200"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        >
          <div className="bg-white border border-[#dfeae8] rounded-[14px] p-[28px] max-w-[440px] w-full shadow-[0px_22px_60px_0px_rgba(23,61,57,0.25)] relative flex flex-col">
            <button
              type="button"
              onClick={() => setVerifyErrorModal('')}
              className="absolute right-[18px] top-[14px] text-[#839896] hover:text-[#102f2e] text-[28px] leading-[28px] cursor-pointer transition-colors"
              aria-label="Close"
            >
              ×
            </button>

            <div className="flex items-center gap-[14px] pr-6">
              <div className="bg-[#fff7f6] border border-[#f1d0cd] rounded-[10px] size-[44px] flex items-center justify-center shrink-0 text-[#bd534d]">
                <span className="material-symbols-outlined text-[22px]">error</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[#bd534d] text-[9.5px] font-bold tracking-[1.15px] uppercase leading-[14px]">
                  Verification Issue
                </span>
                <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[26px] pt-[1px]">
                  Link invalid or expired
                </h3>
              </div>
            </div>

            <div className="mt-[18px] bg-[#fff7f6] border border-[#f1d0cd] rounded-[10px] p-[14px] text-[#7c3531] text-[12.5px] leading-[19px]">
              {verifyErrorModal}
            </div>

            <p className="mt-3 text-[11.5px] text-[#607a77] leading-[17px]">
              You can request a fresh verification email directly from the Sign In page.
            </p>

            <button
              type="button"
              onClick={() => {
                setVerifyErrorModal('');
                navigateToView('login');
              }}
              className="mt-[18px] w-full h-[42px] bg-[#004E47] hover:bg-[#003b36] text-white rounded-[9px] text-[13px] font-semibold transition-colors cursor-pointer shadow-[0_2px_8px_rgba(0,78,71,0.18)]"
            >
              Go to Sign In
            </button>
          </div>
        </div>
      )}

      {/* ── ACCEPT STAFF INVITATION MODAL (PIVODENT DASHBOARD DESIGN) ── */}
      {showInviteModal && (
        <div
          className="fixed inset-0 z-[100] backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-4 animate-in fade-in duration-200"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        >
          <div className="bg-white border border-[#dfeae8] rounded-[14px] p-[28px] w-full max-w-[493px] shadow-[0px_22px_60px_0px_rgba(23,61,57,0.25)] relative flex flex-col">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => {
                window.history.replaceState({}, document.title, '/');
                setShowInviteModal(false);
                setInviteToken('');
                setInvitePassword('');
                setInviteConfirm('');
              }}
              className="absolute right-[18px] top-[14px] text-[#839896] hover:text-[#102f2e] text-[30px] leading-[30px] cursor-pointer"
              aria-label="Close"
            >
              ×
            </button>

            {/* Header */}
            <div className="flex items-center gap-[14px] pr-6">
              <div className="bg-[#eef8f7] border border-[#cde2df] rounded-[10px] size-[44px] flex items-center justify-center shrink-0">
                <img
                  src={assets.dashboardLogo || assets.pivodentLogo}
                  alt="Pivodent"
                  className="w-[28px] h-[28px] object-contain"
                />
              </div>
              <div className="flex flex-col">
                <span className="text-[#1a8a7a] text-[9px] font-bold tracking-[1.17px] uppercase leading-[13.5px]">
                  {inviteRole || 'Staff Member'} Invitation
                </span>
                <h2 className="text-[#102f2e] text-[18px] font-semibold leading-[28px] pt-[2px]">
                  {inviteUserName ? `Welcome, ${inviteUserName}!` : 'Accept Your Invitation'}
                </h2>
              </div>
            </div>

            {/* Context Info Box */}
            <div className="mt-[18px] bg-[#f2f8f7] border border-[#dfeae8] rounded-[10px] p-[12px] text-[#315451] text-[12px] leading-[18px]">
              You have been invited to join{' '}
              <strong className="text-[#102f2e] font-semibold capitalize">
                {inviteClinicName || 'Pivodent'}
              </strong>
              . Create your secure password below to activate your account and access your dashboard.
            </div>

            {inviteError && (
              <div className="mt-[14px] p-[10px] bg-[#fff7f6] border border-[#f1d0cd] rounded-[9px] text-[12px] text-[#bd534d] font-medium flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] text-[#bd534d] shrink-0 mt-0.5">error</span>
                <span>{inviteError}</span>
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (invitePassword.length < 8) {
                  setInviteError('Password must be at least 8 characters long.');
                  return;
                }
                if (invitePassword !== inviteConfirm) {
                  setInviteError('Passwords do not match.');
                  return;
                }
                setInviteLoading(true);
                setInviteError('');
                try {
                  const data = await acceptInvite({
                    token: inviteToken,
                    password: invitePassword,
                    password_confirmation: inviteConfirm,
                  });
                  window.history.replaceState({}, document.title, '/');
                  setShowInviteModal(false);
                  setInviteToken('');
                  setInvitePassword('');
                  setInviteConfirm('');
                  handleLoginSuccess(data);
                  showToast('Invitation accepted! Welcome to your clinic dashboard.', 'success');
                } catch (err) {
                  setInviteError(err.message || 'Failed to accept invitation.');
                } finally {
                  setInviteLoading(false);
                }
              }}
              className="flex flex-col pt-[18px] gap-[14px]"
            >
              {/* Create Password */}
              <div className="flex flex-col gap-[6px]">
                <div className="flex items-center justify-between">
                  <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                    Create password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowInvitePass(!showInvitePass)}
                    className="text-[11px] font-semibold text-[#1a8a7a] hover:text-[#102f2e] flex items-center gap-1 transition-colors cursor-pointer"
                    aria-label={showInvitePass ? 'Hide password' : 'Show password'}
                    title={showInvitePass ? 'Hide password' : 'Show password'}
                  >
                    {showInvitePass ? (
                      <>
                        <Eye size={13} />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <EyeSlash size={13} />
                        <span>Show</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  type={showInvitePass ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={invitePassword}
                  onChange={(e) => setInvitePassword(e.target.value)}
                  {...noCopyPasteProps}
                  placeholder="At least 8 characters"
                  className="bg-[#fbfdfd] border border-[#dbe8e6] min-h-[39px] px-[12px] rounded-[9px] text-[12px] text-[#102f2e] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] transition-colors w-full"
                />
              </div>

              {/* Confirm Password */}
              <div className="flex flex-col gap-[6px]">
                <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                  Confirm password
                </label>
                <div className="relative">
                  <input
                    type={showInvitePass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={inviteConfirm}
                    onChange={(e) => setInviteConfirm(e.target.value)}
                    {...noCopyPasteProps}
                    placeholder="Re-enter your password"
                    className="bg-[#fbfdfd] border border-[#dbe8e6] min-h-[39px] px-[12px] pr-[72px] rounded-[9px] text-[12px] text-[#102f2e] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] transition-colors w-full"
                  />
                  {inviteConfirm && (
                    <div className="absolute right-[10px] top-1/2 -translate-y-1/2 pointer-events-none">
                      {invitePassword === inviteConfirm ? (
                        <CheckCircle size={16} className="text-[#1a8a7a]" weight="fill" />
                      ) : (
                        <span className="text-[10px] font-semibold text-[#bd534d] bg-[#fff7f6] border border-[#f1d0cd] px-[6px] py-[2px] rounded-[6px]">
                          Mismatch
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer Button & Security Notice */}
              <div className="border-t border-[#e9f0ef] pt-[17px] mt-[6px] flex flex-col gap-[12px]">
                <button
                  type="submit"
                  disabled={inviteLoading}
                  className="w-full border border-[#218f8a] rounded-[10px] h-[40px] px-[15px] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_0px_rgba(36,140,135,0.18)] hover:opacity-95 transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                  style={{
                    backgroundImage: 'linear-gradient(165.56deg, rgb(22, 133, 128) 0%, rgb(85, 198, 194) 100%)',
                  }}
                >
                  {inviteLoading ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                      <span>Activating Account...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={16} weight="bold" />
                      <span>Activate & Enter Dashboard</span>
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#7d9290]">
                  <span className="material-symbols-outlined text-[13px]">lock</span>
                  <span>Protected by Pivodent Security</span>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── RESET PASSWORD MODAL (PIVODENT DESIGN) ── */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-[100] backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-4 animate-in fade-in duration-200"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        >
          <div className="bg-white border border-[#dfeae8] rounded-[14px] p-[28px] max-w-[460px] w-full shadow-[0px_22px_60px_0px_rgba(23,61,57,0.25)] relative flex flex-col">
            <button
              type="button"
              onClick={() => setShowResetModal(false)}
              className="absolute right-[18px] top-[14px] text-[#839896] hover:text-[#102f2e] text-[28px] leading-[28px] cursor-pointer transition-colors"
              aria-label="Close"
            >
              ×
            </button>

            <div className="flex items-center gap-[14px] pr-6">
              <div className="bg-[#eef8f7] border border-[#cde2df] rounded-[10px] size-[44px] flex items-center justify-center shrink-0 text-[#004E47]">
                <span className="material-symbols-outlined text-[22px]">key</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[#1a8a7a] text-[9.5px] font-bold tracking-[1.15px] uppercase leading-[14px]">
                  Password Reset
                </span>
                <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[26px] pt-[1px]">
                  Choose a new password
                </h3>
              </div>
            </div>

            <div className="mt-[18px] bg-[#f2f8f7] border border-[#dfeae8] rounded-[10px] p-[12px] text-[#315451] text-[12px] leading-[18px]">
              Updating password for{' '}
              <strong className="text-[#102f2e] font-semibold">
                {resetEmail || 'your account'}
              </strong>
              . Choose a strong password with at least 8 characters.
            </div>

            {resetError && (
              <div className="mt-[14px] p-[10px] bg-[#fff7f6] border border-[#f1d0cd] rounded-[9px] text-[12px] text-[#bd534d] font-medium flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] text-[#bd534d] shrink-0 mt-0.5">error</span>
                <span>{resetError}</span>
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (resetPasswordVal.length < 8) {
                  setResetError('Password must be at least 8 characters long.');
                  return;
                }
                if (resetPasswordVal !== resetConfirmVal) {
                  setResetError('Passwords do not match.');
                  return;
                }
                setResetLoading(true);
                setResetError('');
                try {
                  await resetPassword({
                    token: resetToken,
                    email: resetEmail,
                    password: resetPasswordVal,
                    password_confirmation: resetConfirmVal,
                  });
                  setShowResetModal(false);
                  navigateToView('login');
                  showToast('Password reset successfully! Please sign in with your new password.', 'success');
                } catch (err) {
                  setResetError(err.message || 'Failed to reset password.');
                } finally {
                  setResetLoading(false);
                }
              }}
              className="flex flex-col pt-[18px] gap-[14px]"
            >
              <div className="flex flex-col gap-[6px]">
                <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                  New password
                </label>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    {...noCopyPasteProps}
                    placeholder="Minimum 8 characters"
                    className="w-full h-[42px] pl-3.5 pr-10 rounded-[9px] border border-[#d3e2e0] bg-[#fbfdfd] text-[13px] text-[#102f2e] placeholder:text-[#9cb0ad] focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowResetPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#839896] hover:text-[#102f2e] cursor-pointer transition-colors p-1"
                    aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showResetPassword ? 'visibility' : 'visibility_off'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-[6px]">
                <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                  Confirm new password
                </label>
                <input
                  type={showResetPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  value={resetConfirmVal}
                  onChange={(e) => setResetConfirmVal(e.target.value)}
                  {...noCopyPasteProps}
                  placeholder="Repeat new password"
                  className="w-full h-[42px] px-3.5 rounded-[9px] border border-[#d3e2e0] bg-[#fbfdfd] text-[13px] text-[#102f2e] placeholder:text-[#9cb0ad] focus:outline-none focus:border-[#004E47] focus:ring-3 focus:ring-[#004E47]/10 transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={resetLoading}
                className="mt-1 w-full h-[42px] bg-[#004E47] hover:bg-[#003b36] text-white rounded-[9px] text-[13px] font-semibold transition-colors disabled:opacity-50 cursor-pointer shadow-[0_2px_8px_rgba(0,78,71,0.18)]"
              >
                {resetLoading ? 'Resetting Password...' : 'Save New Password & Sign In'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );

  if (view === 'not-found') {
    const isAuth = Boolean(localStorage.getItem('token') && localStorage.getItem('user'));
    return (
      <>
        {renderModals()}
        <Suspense fallback={<RouteLoader />}>
          <NotFoundPage
            isAuthenticated={isAuth}
            onGoHome={() => {
              navigateToView(isAuth ? 'dashboard' : 'landing');
            }}
          />
        </Suspense>
      </>
    );
  }

  if (view === 'superadmin') {
    return (
      <>
        {renderModals()}
        <ErrorBoundary title="Superadmin Console Error">
          <Suspense fallback={<RouteLoader />}>
            <SuperadminDashboard />
          </Suspense>
        </ErrorBoundary>
      </>
    );
  }

  if (view === 'public-booking') {
    return (
      <>
        {renderModals()}
        <ErrorBoundary title="Booking Portal Error">
          <Suspense fallback={<RouteLoader />}>
            <PublicBookingPortal />
          </Suspense>
        </ErrorBoundary>
      </>
    );
  }

  if (view === 'privacy-policy' || view === 'terms-of-service') {
    const isAuth = Boolean(localStorage.getItem('token') && localStorage.getItem('user'));
    return (
      <>
        {renderModals()}
        <Suspense fallback={<RouteLoader />}>
          <LegalPage
            type={view === 'privacy-policy' ? 'privacy' : 'terms'}
            onBack={() => navigateToView(isAuth ? 'dashboard' : 'landing')}
            onSwitchType={(nextType) =>
              navigateToView(nextType === 'privacy' ? 'privacy-policy' : 'terms-of-service')
            }
          />
        </Suspense>
      </>
    );
  }

  if (view === 'landing') {
    return (
      <>
        {renderModals()}
        <Suspense fallback={<RouteLoader />}>
          <LandingPage
            onLogin={() => navigateToView('login')}
            onGetStarted={() => navigateToView('register')}
            onOpenPrivacy={() => navigateToView('privacy-policy')}
            onOpenTerms={() => navigateToView('terms-of-service')}
            theme={theme}
            toggleTheme={toggleTheme}
          />
        </Suspense>
      </>
    );
  }

  if (view === 'login') {
    return (
      <>
        {renderModals()}
        <Suspense fallback={<RouteLoader />}>
          <LoginPage
            onLogin={handleLoginSuccess}
            onBack={() => navigateToView('landing')}
            onSwitchToRegister={() => navigateToView('register')}
          />
        </Suspense>
      </>
    );
  }

  if (view === 'register') {
    return (
      <>
        {renderModals()}
        <Suspense fallback={<RouteLoader />}>
          <RegisterPage
            onRegister={handleLoginSuccess}
            onBack={() => navigateToView('landing')}
            onSwitchToLogin={() => navigateToView('login')}
          />
        </Suspense>
      </>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#F4F6F8]">
      {renderModals()}
      {showWizard && (
        <ErrorBoundary compact title="Onboarding Wizard Error">
          <Suspense fallback={<RouteLoader />}>
            <OnboardingWizard 
              clinicData={clinic} 
              onComplete={() => {
                setShowWizard(false);
                safeStorageSet(`onboarding_completed_${clinic?.id}`, 'true');
                window.location.reload();
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      {showTourGuide && !showWizard && (
        <Suspense fallback={null}>
          <SystemTourGuide
            isOpen={showTourGuide}
            user={user}
            clinic={clinic}
            onNavigateTab={handleTourNavigateTab}
            onClose={handleCloseTourGuide}
            onComplete={handleCloseTourGuide}
          />
        </Suspense>
      )}
      {/* Sidebar navigation */}
      <Sidebar
        activeTab={effectiveActiveTab}
        setActiveTab={(tab) => {
          setSelectedPatient(null);
          if (tab === 'settings') {
            setSettingsResetKey((prev) => prev + 1);
            setSettingsSubTab('general');
          }
          setActiveTab(tab);
        }}
        onLogout={triggerLogout}
        clinic={clinic}
        user={user}
      />

      {/* Mobile Drawer Overlay */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity duration-300"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          
          {/* Drawer content */}
          <div className="relative flex flex-col w-72 max-w-[80vw] h-full bg-white dark:bg-[#0a100f] shadow-2xl border-r border-outline-variant/40">
            {/* Close button inside drawer */}
            <div className="absolute top-4 right-4 z-10">
              <button 
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 rounded-full hover:bg-surface-container text-on-surface-variant transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            {/* Sidebar navigation list inside drawer (Figma 1294:30914) */}
            <div className="flex-1 flex flex-col h-full pt-10 pb-5 overflow-y-auto px-5" style={{ fontFamily: "'DM Sans', sans-serif" }}>
              <div className="px-2 pb-5 flex items-center gap-[12px] mb-2">
                <div className="size-[50px] rounded-[12px] bg-white flex items-center justify-center shrink-0 shadow-[0px_1px_3.8px_0px_rgba(0,0,0,0.12)]">
                  <img src={assets.dashboardLogo || assets.pivodentLogo} alt="Pivodent" className="w-[38px] h-[37px] object-contain rounded-[4px]" />
                </div>
                <div className="flex flex-col items-start">
                  <h1 className="font-bold text-[#0c3433] text-[17px] leading-[22px] tracking-[0.01em]">
                    PIVODENT
                  </h1>
                  <p className="text-[11px] font-normal text-[#98aba0] leading-[14px] truncate max-w-[150px]">
                    {clinic?.clinic_name || 'Dental Clinic'}
                  </p>
                </div>
              </div>

              <nav className="flex-1 flex flex-col gap-[14px] pt-2">
                {visibleNavItems.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedPatient(null);
                        if (item.id === 'settings') {
                          setSettingsResetKey((prev) => prev + 1);
                          setSettingsSubTab('general');
                        }
                        setActiveTab(item.id);
                        setIsMobileMenuOpen(false);
                      }}
                      style={
                        isActive
                          ? {
                              background:
                                'linear-gradient(#FFFFFF, #FFFFFF) padding-box, linear-gradient(90deg, #FFFFFF 0%, #0F3E38 100%) border-box',
                              border: '1.5px solid transparent',
                              borderRadius: 8,
                              boxShadow: '0px 4px 14px rgba(15, 62, 56, 0.08), 0px 1px 3px rgba(0, 0, 0, 0.04)',
                            }
                          : {
                              border: '1.5px solid transparent',
                              borderRadius: 8,
                            }
                      }
                      className={`w-full flex items-center gap-[12px] px-[16px] py-[10px] transition-all duration-150 cursor-pointer group ${
                        isActive ? '' : 'hover:bg-[#eef6f5]'
                      }`}
                    >
                      <img src={item.icon} alt="" className={`size-[17px] object-contain ${isActive ? 'opacity-100' : 'opacity-85 group-hover:opacity-100'}`} />
                      <span className={`text-[14px] font-medium leading-[20px] ${isActive ? 'text-[#021916]' : 'text-[#315451] group-hover:text-[#0F3E38]'}`}>
                        {roleConfig.roleKey === 'dentist' && item.id === 'patients' ? 'My Patients' : item.label}
                      </span>
                    </button>
                  );
                })}
              </nav>

              <div className="pt-4 border-t border-[#edf3f2]">
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    triggerLogout();
                  }}
                  className="w-full flex items-center gap-[10px] px-[16px] py-[10px] rounded-[8px] border-[1.5px] border-transparent text-[14px] font-medium leading-[20px] text-[#315451] hover:text-[#0F3E38] hover:bg-[#eef6f5] transition-all duration-150 cursor-pointer"
                >
                  <img src={assets.figmaNavSignout} alt="" className="size-[16px] object-contain" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main content body */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative" style={{ background: '#F0F4F3' }}>

        {/* ── Top App Bar ── */}
        <header
          className="flex justify-between items-center w-full px-4 md:px-[20px] py-[14px] shrink-0 z-40 bg-white border-b border-[#e4eeed]"
          style={{ minHeight: 74, fontFamily: "'DM Sans', sans-serif" }}
        >
          {/* Mobile menu toggle & title (hidden on desktop) */}
          <div className="flex items-center gap-2 sm:gap-3 md:hidden min-w-0">
            {activeTab === 'patients' && selectedPatient ? (
              <button 
                onClick={() => setSelectedPatient(null)}
                className="p-1.5 -ml-1 text-[#0E3F39] hover:bg-slate-100 rounded-full transition-colors cursor-pointer shrink-0"
                aria-label="Back to patients"
              >
                <span className="material-symbols-outlined text-[20px]">arrow_back_ios_new</span>
              </button>
            ) : (
              <button 
                onClick={() => setIsMobileMenuOpen(true)}
                data-tour="mobile-menu"
                className="p-1.5 -ml-1 text-slate-700 hover:bg-slate-100 rounded-full transition-colors cursor-pointer shrink-0"
                aria-label="Open mobile menu"
              >
                <span className="material-symbols-outlined text-[22px]">menu</span>
              </button>
            )}
            {activeTab === 'overview' ? (
              <div
                className="flex flex-col min-w-0 min-h-[38px] justify-center overflow-hidden"
                onMouseEnter={() => setIsHeaderPaused(true)}
                onMouseLeave={() => setIsHeaderPaused(false)}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeOverviewSlide.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.25, ease: 'easeInOut' }}
                    className="flex flex-col min-w-0"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {activeOverviewSlide.badge && (
                        <span
                          className={`text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md shrink-0 ${
                            activeOverviewSlide.tone === 'danger'
                              ? 'bg-[#fbe5e2] text-[#c73e37]'
                              : activeOverviewSlide.tone === 'warning'
                                ? 'bg-[#fcf0da] text-[#a56e28]'
                                : 'bg-[#dff4f2] text-[#157d78]'
                          }`}
                        >
                          {activeOverviewSlide.badge}
                        </span>
                      )}
                      <h2 className="truncate text-[#102f2e] text-[17px] font-normal leading-[22px]">
                        {activeOverviewSlide.title}
                      </h2>
                    </div>
                    <span className="truncate text-[#7d9290] text-[11px] leading-[14px]">
                      {activeOverviewSlide.subtitle}
                    </span>
                  </motion.div>
                </AnimatePresence>
              </div>
            ) : activeTab === 'schedule' ? (
              <div className="flex flex-col min-w-0">
                <h2 className="truncate text-[#102f2e] text-[18px] font-normal leading-[24px]">
                  Appointment Calendar
                </h2>
                <span className="truncate text-[#7d9290] text-[11px] leading-[14px]">
                  Review schedules and update appointment status.
                </span>
              </div>
            ) : activeTab === 'patients' && !selectedPatient ? (
              <div className="flex flex-col min-w-0">
                <h2 className="truncate text-[#102f2e] text-[18px] font-normal leading-[24px]">
                  Patient records
                </h2>
                <span className="truncate text-[#7d9290] text-[11px] leading-[14px]">
                  Search, review, and maintain complete patient records
                </span>
              </div>
            ) : activeTab === 'patients' && selectedPatient ? (
              <div className="flex flex-col min-w-0">
                <h2 className="truncate text-[#102f2e] text-[18px] font-normal leading-[24px]">
                  View Patient Information
                </h2>
                <span className="truncate text-[#7d9290] text-[11px] leading-[14px]">
                  Review patient details
                </span>
              </div>
            ) : activeTab === 'reports' ? (
              <div className="flex flex-col min-w-0">
                <h2 className="truncate text-[#102f2e] text-[18px] font-normal leading-[24px]">
                  Reports & analytics
                </h2>
                <span className="truncate text-[#7d9290] text-[11px] leading-[14px]">
                  Explore operational trends, patient growth, and clinic performance.
                </span>
              </div>
            ) : activeTab === 'staff' ? (
              <div className="flex flex-col min-w-0">
                <h2 className="truncate text-[#102f2e] text-[18px] font-normal leading-[24px]">
                  Access control
                </h2>
                <span className="truncate text-[#7d9290] text-[11px] leading-[14px]">
                  Manage clinic users, roles, account access, and login information.
                </span>
              </div>
            ) : activeTab === 'settings' ? (
              <div className="flex flex-col min-w-0">
                <h2 className="truncate text-[#102f2e] text-[18px] font-normal leading-[24px]">
                  {getSettingsHeaderCopy().title}
                </h2>
                <span className="truncate text-[#7d9290] text-[11px] leading-[14px]">
                  {getSettingsHeaderCopy().subtitle}
                </span>
              </div>
            ) : (
              <div className="flex flex-col min-w-0">
                <span className="truncate text-[#102f2e] text-[16px] font-semibold leading-[20px]">
                  {getPageHeaderTitle()}
                </span>
              </div>
            )}
          </div>

          {/* Page Title (desktop) */}
          <div className="hidden md:flex items-center gap-2 min-w-0">
            {((activeTab === 'patients' && selectedPatient) || activeTab === 'inbox') && (
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'inbox') {
                    setActiveTab('overview');
                  } else {
                    setSelectedPatient(null);
                  }
                }}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#0E3F39] hover:bg-slate-100 transition-colors cursor-pointer -ml-1.5"
                title={activeTab === 'inbox' ? 'Back to Dashboard' : 'Back to Patients'}
              >
                <span className="material-symbols-outlined text-[16px]">arrow_back_ios_new</span>
              </button>
            )}
            {activeTab === 'inbox' ? (
              <div className="flex flex-col min-w-0">
                <h1 className="text-[#102f2e] text-[24px] font-normal leading-[32px] truncate">
                  Messenger Inbox
                </h1>
                <p className="text-[#7d9290] text-[14px] leading-[20px] truncate">
                  Reply to patients and resolve requests forwarded by the clinic chatbot.
                </p>
              </div>
            ) : activeTab === 'overview' ? (
              <div
                className="flex flex-col min-w-0 min-h-[48px] justify-center overflow-hidden"
                onMouseEnter={() => setIsHeaderPaused(true)}
                onMouseLeave={() => setIsHeaderPaused(false)}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeOverviewSlide.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.28, ease: 'easeInOut' }}
                    className="flex flex-col min-w-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {activeOverviewSlide.badge && (
                        <span
                          className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md shrink-0 ${
                            activeOverviewSlide.tone === 'danger'
                              ? 'bg-[#fbe5e2] text-[#c73e37]'
                              : activeOverviewSlide.tone === 'warning'
                                ? 'bg-[#fcf0da] text-[#a56e28]'
                                : 'bg-[#dff4f2] text-[#157d78]'
                          }`}
                        >
                          {activeOverviewSlide.badge}
                        </span>
                      )}
                      <h1 className="text-[#102f2e] text-[24px] font-normal leading-[32px] truncate">
                        {activeOverviewSlide.title}
                      </h1>
                      {activeOverviewSlide.actionLabel && activeOverviewSlide.onAction && (
                        <button
                          type="button"
                          onClick={activeOverviewSlide.onAction}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                            activeOverviewSlide.tone === 'danger'
                              ? 'bg-[#c73e37] text-white hover:bg-[#b0342e]'
                              : activeOverviewSlide.tone === 'warning'
                                ? 'bg-[#a56e28] text-white hover:bg-[#8d5d20]'
                                : 'bg-[#0F3E38] text-white hover:bg-[#14554d]'
                          }`}
                        >
                          {activeOverviewSlide.actionLabel}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-[#7d9290] text-[12px] leading-[16px] truncate">
                        {activeOverviewSlide.subtitle}
                      </p>
                      {overviewHeaderSlides.length > 1 && (
                        <div className="flex items-center gap-1 shrink-0 ml-1" aria-label="Header notice switcher">
                          {overviewHeaderSlides.map((slide, idx) => {
                            const isCurrent = slide.id === activeOverviewSlide.id;
                            return (
                              <button
                                key={slide.id}
                                type="button"
                                onClick={() => setHeaderSlideIndex(idx)}
                                aria-label={`Show ${slide.id}`}
                                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                  isCurrent ? 'w-3.5 bg-[#167b77]' : 'w-1.5 bg-[#cbe0dd] hover:bg-[#9ec4bf]'
                                }`}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            ) : activeTab === 'schedule' ? (
              <div className="flex flex-col min-w-0">
                <h1 className="text-[#102f2e] text-[24px] font-normal leading-[32px] truncate">
                  Appointment Calendar
                </h1>
                <p className="text-[#7d9290] text-[12px] leading-[16px] truncate">
                  Review schedules and update appointment status.
                </p>
              </div>
            ) : activeTab === 'patients' && !selectedPatient ? (
              <div className="flex flex-col min-w-0">
                <h1 className="text-[#102f2e] text-[24px] font-normal leading-[32px] truncate">
                  Patient records
                </h1>
                <p className="text-[#7d9290] text-[12px] leading-[16px] truncate">
                  Search, review, and maintain complete patient records
                </p>
              </div>
            ) : activeTab === 'reports' ? (
              <div className="flex flex-col min-w-0">
                <h1 className="text-[#102f2e] text-[24px] font-normal leading-[32px] truncate">
                  Reports & analytics
                </h1>
                <p className="text-[#7d9290] text-[12px] leading-[16px] truncate">
                  Explore operational trends, patient growth, and clinic performance.
                </p>
              </div>
            ) : activeTab === 'staff' ? (
              <div className="flex flex-col min-w-0">
                <h1 className="text-[#102f2e] text-[24px] font-normal leading-[32px] truncate">
                  Access control
                </h1>
                <p className="text-[#7d9290] text-[12px] leading-[16px] truncate">
                  Manage clinic users, roles, account access, and login information.
                </p>
              </div>
            ) : activeTab === 'settings' ? (
              <div className="flex flex-col min-w-0">
                <h1 className="text-[#102f2e] text-[24px] font-normal leading-[32px] truncate">
                  {getSettingsHeaderCopy().title}
                </h1>
                <p className="text-[#7d9290] text-[14px] leading-[20px] truncate">
                  {getSettingsHeaderCopy().subtitle}
                </p>
              </div>
            ) : activeTab === 'profile' ? (
              <div className="flex flex-col min-w-0">
                <h1 className="text-[#102f2e] text-[24px] font-normal leading-[32px] truncate">
                  My Profile
                </h1>
                <p className="text-[#7d9290] text-[14px] leading-[20px] truncate">
                  View your account information, access, and workspace details.
                </p>
              </div>
            ) : (
              <div className="flex flex-col min-w-0">
                <h1 className="text-[#102f2e] text-[24px] font-normal leading-[32px] truncate">
                  {activeTab === 'patients' && selectedPatient ? 'View Patient Information' : getPageHeaderTitle()}
                </h1>
                {activeTab === 'patients' && selectedPatient && (
                  <p className="text-[#7d9290] text-[12px] leading-[16px] truncate">
                    Review patient details
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Trailing Actions (Figma I1410:21781;1410:21739) */}
          <div data-tour="header-actions" className="flex items-center gap-[12px] sm:gap-[15px] ml-auto shrink-0">
            {/* Quick Start Walkthrough Trigger */}
            <button
              type="button"
              onClick={handleOpenTourGuide}
              className="bg-white border border-[#e1ebe9] rounded-[10px] size-[38px] hover:bg-[#f3f8f7] hover:border-[#cde2df] text-[#315451] hover:text-[#147972] transition-colors cursor-pointer flex items-center justify-center"
              aria-label="Quick Start"
              title="Quick Start"
            >
              <Question size={19} weight="regular" />
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button 
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                className="notification-bell-btn bg-white border border-[#e1ebe9] rounded-[10px] size-[38px] hover:bg-[#f3f8f7] transition-colors relative cursor-pointer flex items-center justify-center"
                aria-label="Notifications"
              >
                <img src={assets.figmaDashBell || assets.iconBell} alt="Notifications" className="size-[18px] object-contain" />
                {unreadCount > 0 ? (
                  <span
                    className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 bg-[#ef6e67] text-white text-[9px] font-bold rounded-full flex items-center justify-center shadow-xs pointer-events-none"
                    style={{ lineHeight: '1' }}
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : (
                  <span className="absolute bg-[#ef6e67] border-[1.33px] border-white rounded-[3px] size-[6px] left-[22.5px] top-[7px] pointer-events-none" />
                )}
              </button>
              
              {showNotifications && (
                <Suspense fallback={null}>
                  <NotificationCenter 
                    isOpen={showNotifications} 
                    onClose={() => setShowNotifications(false)} 
                    setActiveTab={setActiveTab}
                  />
                </Suspense>
              )}
            </div>

            {/* User Avatar Pill & Account Dropdown */}
            <div className="relative select-none">
              <button
                type="button"
                onClick={() => setShowAccountDropdown(!showAccountDropdown)}
                className="flex items-center gap-[8px] p-1 rounded-[10px] hover:bg-[#f3f8f7] transition-colors cursor-pointer text-left focus:outline-none"
                aria-label="Account Settings"
              >
                <div
                  className="size-[34px] rounded-[10px] flex items-center justify-center shrink-0 overflow-hidden"
                  style={{
                    backgroundImage: 'linear-gradient(145deg, rgb(19, 124, 119) 6.17%, rgb(75, 186, 181) 93.83%)',
                  }}
                >
                  {(user?.avatar_url || user?.permissions?.avatar_url) ? (
                    <img
                      src={user?.avatar_url || user?.permissions?.avatar_url}
                      alt={user?.name || 'Profile'}
                      className="size-[34px] object-cover"
                    />
                  ) : (
                    <span className="text-white text-[10px] font-bold leading-[15px]">
                      {user?.name ? user.name.replace(/^Dr\.\s*/i, '').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase() : 'AD'}
                    </span>
                  )}
                </div>
                <div className="hidden sm:flex flex-col items-start gap-[2px]">
                  <span className="text-[#143c3b] text-[12px] font-bold leading-[16px]">
                    {user?.name || 'Alex Dela Cruz'}
                  </span>
                  <span className="text-[#8ca09e] text-[10px] font-normal leading-[14px]">
                    {roleConfig.pillLabel}
                  </span>
                </div>
              </button>

              {/* Account Dropdown Menu */}
              {showAccountDropdown && (
                <>
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setShowAccountDropdown(false)} 
                  />
                  <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] border border-slate-100 py-2 z-50 animate-in fade-in zoom-in-95 duration-150 font-['Work_Sans']">
                    {/* User Info Header */}
                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-xs font-semibold text-slate-800 truncate">{user?.name || 'Clinic Account'}</p>
                      <p className="text-[11px] text-slate-400 truncate">{user?.email || 'admin@pivodent.com'}</p>
                    </div>

                    {/* My Profile Link (Figma Node 1650:21994 / 1715:22580) */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountDropdown(false);
                        setSelectedPatient(null);
                        setActiveTab('profile');
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 hover:text-[#0E3F39] hover:bg-[#F0F4F3] transition-colors cursor-pointer text-left"
                    >
                      <User size={16} className="text-[#0E3F39]" />
                      <span>My Profile</span>
                    </button>

                    {/* Subscription Link — Clinic Owner only (Figma Node 787:19634) */}
                    {roleConfig.canManageSubscription && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountDropdown(false);
                          setSelectedPatient(null);
                          setActiveTab('subscription');
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 hover:text-[#0E3F39] hover:bg-[#F0F4F3] transition-colors cursor-pointer text-left"
                      >
                        <CreditCard size={16} className="text-[#0E3F39]" />
                        <span>Subscription &amp; Plans</span>
                      </button>
                    )}

                    {/* Quick Start */}
                    <button
                      type="button"
                      onClick={handleOpenTourGuide}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-slate-700 hover:text-[#0E3F39] hover:bg-[#F0F4F3] transition-colors cursor-pointer text-left"
                    >
                      <Compass size={16} className="text-[#0E3F39]" />
                      <span>Quick Start</span>
                    </button>

                    {/* Sign out */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountDropdown(false);
                        triggerLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left border-t border-slate-100"
                    >
                      <SignOut size={16} className="text-rose-500" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable content canvas */}
        <div className="flex-1 overflow-y-auto w-full flex flex-col min-w-0" style={{ background: '#F0F4F3' }}>
          {/* Persistent Maintenance Banners (shown on every tab) & Non-overview Announcements */}
          {platformAnnouncements
            .filter((ann) => {
              if (ann.type === 'maintenance') return true;
              if (activeTab === 'overview') return false; // Rotates smoothly in the "Good morning" header on Dashboard
              return !dismissedAnnouncementIds.includes(ann.id);
            })
            .map((ann) => {
              const styleMap =
                ann.type === 'maintenance'
                  ? 'bg-[#fbe5e2] border-[#f5c7c2] text-[#9f2d28]'
                  : ann.type === 'warning'
                    ? 'bg-[#fcf0da] border-[#f2d6a2] text-[#8a5819]'
                    : 'bg-[#dff4f2] border-[#bce5e0] text-[#0f4c49]';
              const badgeLabel =
                ann.type === 'maintenance'
                  ? 'MAINTENANCE'
                  : ann.type === 'warning'
                    ? 'NOTICE'
                    : 'ANNOUNCEMENT';
              return (
                <div
                  key={ann.id}
                  className={`mx-4 md:mx-5 mt-3 px-4 py-2.5 rounded-xl border text-[12px] flex items-start justify-between gap-3 shrink-0 ${styleMap}`}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/70 shrink-0">
                      {badgeLabel}
                    </span>
                    <strong className="font-bold">{ann.title}:</strong>
                    <span className="leading-snug">{ann.message}</span>
                  </div>
                  {ann.type !== 'maintenance' && (
                    <button
                      type="button"
                      onClick={() => handleDismissAnnouncement(ann.id)}
                      aria-label="Dismiss announcement"
                      className="text-current opacity-70 hover:opacity-100 font-bold text-sm leading-none px-1 cursor-pointer shrink-0"
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}

          <ErrorBoundary key={effectiveActiveTab} compact title="Section Error">
            <Suspense fallback={<TabLoader />}>
              {renderTabContent()}
            </Suspense>
          </ErrorBoundary>

          {/* Confirm Modal */}
          <ConfirmModal
            isOpen={showLogoutConfirm}
            title="Are you sure you want to log out?"
            confirmText="Yes"
            cancelText="No"
            type="logout"
            onConfirm={() => {
               setShowLogoutConfirm(false);
               handleLogout();
            }}
            onCancel={() => setShowLogoutConfirm(false)}
          />
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <NotificationProvider>
      <AppContent />
    </NotificationProvider>
  );
}
