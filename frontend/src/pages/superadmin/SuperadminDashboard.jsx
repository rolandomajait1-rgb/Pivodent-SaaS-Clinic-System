import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import ConfirmModal from '../../components/ui/ConfirmModal';
import superadminAssets from '../../assets/superadmin';
import { planSchema, validateWithSchema } from '../../validation/schemas';
import { safeStorageGet, safeStorageSet } from '../../utils/storage';
import { PlanDistributionChart, NewTenantsLineChart } from './components/SuperadminCharts';
import { ResetAccessConfirmModal, ResetAccessSentModal } from './components/ResetAccessModals';
import AccountSecurityView from './components/AccountSecurityView';
import {
  ExpiringTrialsCard,
  PendingApplicationsView,
  SubscriptionPlansView,
  PlanFormModal,
  RejectApplicationModal,
} from './components/PendingAndPlansViews';
import { normalizePlanFeaturesList } from './utils/superadminHelpers';

const resolveSuperadminBaseUrl = () => {
  const raw = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '';
  if (raw) {
    const origin = raw
      .replace(/\/api(\/dashboard|\/superadmin|\/public\/clinics)?\/?$/, '')
      .replace(/\/+$/, '');
    return `${origin}/api/superadmin`;
  }
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (window.location.port === '5173' || (hostname !== 'localhost' && hostname !== '127.0.0.1')) {
      return '/api/superadmin';
    }
    return `http://${hostname}:8000/api/superadmin`;
  }
  return '/api/superadmin';
};

const SUPERADMIN_API_URL = resolveSuperadminBaseUrl();

const DM_SANS_STYLE = {
  fontFamily: "'DM Sans', sans-serif",
  fontVariationSettings: '"opsz" 14',
};

function getInitials(name, fallback = 'AD') {
  const cleaned = String(name || '').trim();
  if (!cleaned) return fallback;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function normalizePlanTier(planName, planCode) {
  const combined = `${planName || ''} ${planCode || ''}`.toLowerCase();
  if (combined.includes('enterprise')) return 'enterprise';
  if (combined.includes('growth') || combined.includes('pro')) return 'growth';
  return 'starter';
}

function formatShortDate(dateValue) {
  if (!dateValue) return '—';
  const dt = new Date(dateValue);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatAuditTimestamp(rawTs) {
  if (!rawTs) return '—';
  const normalized = String(rawTs).includes('T') ? rawTs : String(rawTs).replace(' ', 'T');
  const dt = new Date(normalized);
  if (Number.isNaN(dt.getTime())) return String(rawTs);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfToday.getDate() - 1);

  const timeStr = dt.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  if (dt >= startOfToday) return `Today, ${timeStr}`;
  if (dt >= startOfYesterday) return `Yesterday, ${timeStr}`;

  const datePart = dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
  return `${datePart}, ${timeStr}`;
}

function formatActionLabel(action) {
  const raw = String(action || 'Activity').trim();
  const map = {
    APPROVED: 'Clinic Account Approved',
    REJECTED: 'Application Rejected',
    OWNER_PASSWORD_RESET: 'Owner access reset',
    OWNER_VERIFIED: 'Owner account verified',
    SUBSCRIPTION_UPDATED: 'Plan updated',
    PLAN_CREATED: 'Plan created',
    PLAN_UPDATED: 'Plan updated',
    PLAN_DELETED: 'Plan deleted',
    SUSPENDED: 'Tenant suspended',
    ACTIVATED: 'Tenant activated',
    STATUS_CHANGED: 'Tenant status updated',
    TRIAL_SWEEP: 'Trial sweep completed',
    PASSWORD_CHANGED: 'Password updated',
    PROFILE_UPDATED: 'Profile updated',
    SUPERADMIN_CREATED: 'Admin account created',
    SUPERADMIN_REMOVED: 'Admin account removed',
    ANNOUNCEMENT_CREATED: 'Announcement published',
    ANNOUNCEMENT_UPDATED: 'Announcement updated',
    ANNOUNCEMENT_TOGGLED: 'Announcement toggled',
    ANNOUNCEMENT_DELETED: 'Announcement deleted',
  };
  const key = raw.toUpperCase().replace(/\s+/g, '_');
  if (map[key]) return map[key];
  return raw
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function StatusBadge({ status }) {
  const norm = String(status || '').toLowerCase();

  if (norm === 'active') {
    return (
      <span className="inline-flex items-center justify-center px-[10px] py-[3px] rounded-full bg-[#e1f5e9] text-[#188c60] font-bold text-[11px] leading-[15px] whitespace-nowrap">
        Active
      </span>
    );
  }
  if (norm === 'trial') {
    return (
      <span className="inline-flex items-center justify-center px-[10px] py-[3px] rounded-full bg-[#e6eef9] text-[#5574a6] font-bold text-[11px] leading-[15px] whitespace-nowrap">
        Trial
      </span>
    );
  }
  if (norm === 'pending') {
    return (
      <span className="inline-flex items-center justify-center px-[10px] py-[3px] rounded-full bg-[#fbedd8] text-[#a56e28] font-bold text-[11px] leading-[15px] whitespace-nowrap">
        Pending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center px-[10px] py-[3px] rounded-full bg-[#fde9e7] text-[#b44f49] font-bold text-[11px] leading-[15px] whitespace-nowrap">
      Inactive
    </span>
  );
}

export function PlanBadge({ plan, code }) {
  const tier = normalizePlanTier(plan, code);

  if (tier === 'enterprise') {
    return (
      <span className="inline-flex items-center justify-center px-[10px] py-[3px] rounded-full bg-[rgba(23,135,125,0.09)] text-[#17877d] font-bold text-[11px] leading-[15px] whitespace-nowrap">
        Enterprise
      </span>
    );
  }
  if (tier === 'growth') {
    return (
      <span className="inline-flex items-center justify-center px-[10px] py-[3px] rounded-full bg-[rgba(207,139,36,0.12)] text-[#cf8b24] font-bold text-[11px] leading-[15px] whitespace-nowrap">
        Growth
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center px-[10px] py-[3px] rounded-full bg-[rgba(109,131,214,0.12)] text-[#6d83d6] font-bold text-[11px] leading-[15px] whitespace-nowrap">
      Starter
    </span>
  );
}

function KpiCard({ accentColor, label, value, subtext, onClick }) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`bg-white border-[0.667px] border-[#e0ebe9] rounded-[12px] p-[16px] shadow-[0px_2px_5px_rgba(35,76,70,0.03)] flex flex-col items-start min-w-0 ${
        onClick ? 'cursor-pointer hover:border-[#bdd6d2] transition-colors' : ''
      }`}
    >
      <div
        className="h-[4px] w-[32px] rounded-full shrink-0"
        style={{ backgroundColor: accentColor }}
      />
      <p className="pt-[16px] text-[#7f9592] text-[14px] font-medium leading-[20px] truncate max-w-full">
        {label}
      </p>
      <p className="pt-[4px] text-[#104645] text-[32px] font-bold leading-[48px]">{value}</p>
      <p className="pt-[8px] text-[#7d9290] text-[12px] font-normal leading-[16px] truncate max-w-full">
        {subtext}
      </p>
    </div>
  );
}

function SidebarSvgIcon({ type, active }) {
  const color = active ? '#104645' : '#c1dedb';
  if (type === 'pending') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" className="shrink-0">
        <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" strokeLinecap="round" />
        <rect x="9" y="3" width="6" height="4" rx="1" />
        <path d="M9 12h6M9 16h4" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'plans') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" className="shrink-0">
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" className="shrink-0">
      <circle cx="12" cy="12" r="3" />
      <path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function SuperadminDashboard() {
  const [token, setToken] = useState(() => localStorage.getItem('superadmin_token'));
  const [user, setUser] = useState(() => safeStorageGet('superadmin_user', null));

  // Sign-in & password recovery state
  const initialResetParams = useMemo(() => {
    if (typeof window === 'undefined') return { token: '', email: '' };
    const params = new URLSearchParams(window.location.search);
    return {
      token: params.get('reset_token') || '',
      email: params.get('email') || '',
    };
  }, []);

  const [email, setEmail] = useState(initialResetParams.email);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [authView, setAuthView] = useState(() =>
    initialResetParams.token ? 'reset' : 'login'
  ); // login | forgot | reset
  const [loginError, setLoginError] = useState('');
  const [loginSuccess, setLoginSuccess] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Superadmin Forgot / Reset Password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetToken, setResetToken] = useState(initialResetParams.token);
  const [resetEmail, setResetEmail] = useState(initialResetParams.email);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetConfirmVal, setResetConfirmVal] = useState('');
  const [isSubmittingReset, setIsSubmittingReset] = useState(false);

  // Navigation & mobile menu
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard | clinics | pending | activity | plans | account
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Core data
  const [stats, setStats] = useState(null);
  const [clinics, setClinics] = useState([]);
  const [pendingApplications, setPendingApplications] = useState([]);
  const [plans, setPlans] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [logMeta, setLogMeta] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [availableLogActions, setAvailableLogActions] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [lastLoginAt, setLastLoginAt] = useState(null);
  const [superadmins, setSuperadmins] = useState([]);
  const [announcements, setAnnouncements] = useState([]);

  // Filters
  const [clinicSearch, setClinicSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');

  const [logSearch, setLogSearch] = useState('');
  const [logActionFilter, setLogActionFilter] = useState('all');
  const [logDateFrom, setLogDateFrom] = useState('');
  const [logDateTo, setLogDateTo] = useState('');
  const [logPage, setLogPage] = useState(1);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  // Feedback banners
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Reset owner access workflow
  const [resetTargetClinic, setResetTargetClinic] = useState(null);
  const [isResettingOwner, setIsResettingOwner] = useState(false);
  const [resetSentResult, setResetSentResult] = useState(null);

  // Manage clinic modal (status, plan, trial extension, verify owner)
  const [managingClinic, setManagingClinic] = useState(null);
  const [manageStatus, setManageStatus] = useState('active');
  const [managePlanId, setManagePlanId] = useState('');
  const [manageExtendDays, setManageExtendDays] = useState('');
  const [manageError, setManageError] = useState('');
  const [isSavingClinic, setIsSavingClinic] = useState(false);
  const [isVerifyingOwner, setIsVerifyingOwner] = useState(false);
  const [confirmSuspendClinic, setConfirmSuspendClinic] = useState(null);

  // Pending applications reject modal
  const [rejectingApp, setRejectingApp] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  // Trial sweep
  const [isRunningTrialSweep, setIsRunningTrialSweep] = useState(false);

  // Plans CRUD modal
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [planName, setPlanName] = useState('');
  const [planCode, setPlanCode] = useState('');
  const [planPrice, setPlanPrice] = useState(0);
  const [appointmentLimit, setAppointmentLimit] = useState(-1);
  const [staffLimit, setStaffLimit] = useState(-1);
  const [planFeatures, setPlanFeatures] = useState('');
  const [planError, setPlanError] = useState('');
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [deletingPlanId, setDeletingPlanId] = useState(null);
  const [confirmDeletePlan, setConfirmDeletePlan] = useState(null);

  // Account, Team & Announcements states
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [deletingAdmin, setDeletingAdmin] = useState(null);
  const [isSavingAnn, setIsSavingAnn] = useState(false);
  const [annError, setAnnError] = useState('');
  const [deletingAnnId, setDeletingAnnId] = useState(null);

  const timersRef = useRef([]);
  const activeAbortRef = useRef(null);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => clearTimeout(id));
      timers.length = 0;
      activeAbortRef.current?.abort();
    };
  }, []);

  const showTemporarySuccess = useCallback((message, duration = 3500) => {
    setActionError('');
    setActionSuccess(message);
    const id = setTimeout(() => setActionSuccess(''), duration);
    timersRef.current.push(id);
  }, []);

  const getHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const superadminFetch = useCallback(
    async (url, options = {}) => {
      const res = await fetch(url, {
        ...options,
        headers: {
          ...getHeaders(),
          ...(options.headers || {}),
        },
      });

      if (res.status === 401) {
        localStorage.removeItem('superadmin_token');
        localStorage.removeItem('superadmin_user');
        setToken(null);
        setUser(null);
        setLoginError('Your superadmin session has expired. Please sign in again.');
        return null;
      }

      return res;
    },
    [getHeaders]
  );

  const fetchStats = useCallback(
    async ({ signal } = {}) => {
      try {
        const res = await superadminFetch(`${SUPERADMIN_API_URL}/stats`, { signal });
        if (res && res.ok && !signal?.aborted) {
          const data = await res.json().catch(() => null);
          if (data && typeof data === 'object' && !signal?.aborted) setStats(data);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
      }
    },
    [superadminFetch]
  );

  const fetchClinics = useCallback(
    async ({ signal } = {}) => {
      try {
        const res = await superadminFetch(`${SUPERADMIN_API_URL}/clinics`, { signal });
        if (res && res.ok && !signal?.aborted) {
          const data = await res.json().catch(() => []);
          if (!signal?.aborted) setClinics(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
      }
    },
    [superadminFetch]
  );

  const fetchPendingApplications = useCallback(
    async ({ signal } = {}) => {
      try {
        const res = await superadminFetch(`${SUPERADMIN_API_URL}/pending-applications`, { signal });
        if (res && res.ok && !signal?.aborted) {
          const data = await res.json().catch(() => []);
          if (!signal?.aborted) setPendingApplications(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
      }
    },
    [superadminFetch]
  );

  const fetchPlans = useCallback(
    async ({ signal } = {}) => {
      try {
        const res = await superadminFetch(`${SUPERADMIN_API_URL}/plans`, { signal });
        if (res && res.ok && !signal?.aborted) {
          const data = await res.json().catch(() => []);
          if (!signal?.aborted) setPlans(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
      }
    },
    [superadminFetch]
  );

  const fetchActivityLogs = useCallback(
    async ({ signal, page = 1, search = '', action = 'all', dateFrom = '', dateTo = '' } = {}) => {
      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        params.set('per_page', '25');
        if (search && search.trim()) params.set('search', search.trim());
        if (action && action !== 'all') params.set('action', action);
        if (dateFrom) params.set('date_from', dateFrom);
        if (dateTo) params.set('date_to', dateTo);

        const res = await superadminFetch(
          `${SUPERADMIN_API_URL}/activity-logs?${params.toString()}`,
          { signal }
        );
        if (res && res.ok && !signal?.aborted) {
          const data = await res.json().catch(() => null);
          if (!signal?.aborted && data) {
            if (Array.isArray(data)) {
              setActivityLogs(data);
              setLogMeta({
                current_page: 1,
                last_page: 1,
                per_page: data.length || 25,
                total: data.length,
              });
            } else {
              setActivityLogs(Array.isArray(data.data) ? data.data : []);
              if (data.meta) setLogMeta(data.meta);
              if (Array.isArray(data.available_actions)) {
                setAvailableLogActions(data.available_actions);
              }
            }
          }
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
      }
    },
    [superadminFetch]
  );

  const fetchSessions = useCallback(
    async ({ signal } = {}) => {
      try {
        const res = await superadminFetch(`${SUPERADMIN_API_URL}/auth/sessions`, { signal });
        if (res && res.ok && !signal?.aborted) {
          const data = await res.json().catch(() => null);
          if (data && !signal?.aborted) {
            setSessions(Array.isArray(data.sessions) ? data.sessions : []);
            setLastLoginAt(data.last_login_at || null);
          }
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
      }
    },
    [superadminFetch]
  );

  const fetchSuperadmins = useCallback(
    async ({ signal } = {}) => {
      try {
        const res = await superadminFetch(`${SUPERADMIN_API_URL}/admins`, { signal });
        if (res && res.ok && !signal?.aborted) {
          const data = await res.json().catch(() => []);
          if (!signal?.aborted) setSuperadmins(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
      }
    },
    [superadminFetch]
  );

  const fetchAnnouncements = useCallback(
    async ({ signal } = {}) => {
      try {
        const res = await superadminFetch(`${SUPERADMIN_API_URL}/announcements`, { signal });
        if (res && res.ok && !signal?.aborted) {
          const data = await res.json().catch(() => []);
          if (!signal?.aborted) setAnnouncements(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
      }
    },
    [superadminFetch]
  );

  const refreshAll = useCallback(
    (externalSignal) => {
      let signal = externalSignal;
      if (!signal) {
        activeAbortRef.current?.abort();
        const controller = new AbortController();
        activeAbortRef.current = controller;
        signal = controller.signal;
      }
      fetchStats({ signal });
      fetchClinics({ signal });
      fetchPendingApplications({ signal });
      fetchPlans({ signal });
      fetchActivityLogs({ signal, page: 1 });
      fetchSessions({ signal });
      fetchSuperadmins({ signal });
      fetchAnnouncements({ signal });
    },
    [
      fetchStats,
      fetchClinics,
      fetchPendingApplications,
      fetchPlans,
      fetchActivityLogs,
      fetchSessions,
      fetchSuperadmins,
      fetchAnnouncements,
    ]
  );

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        refreshAll(controller.signal);
      }
    });
    return () => {
      controller.abort();
    };
  }, [token, refreshAll]);

  useEffect(() => {
    if (!token || activeTab !== 'activity') return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchActivityLogs({
        signal: controller.signal,
        page: logPage,
        search: logSearch,
        action: logActionFilter,
        dateFrom: logDateFrom,
        dateTo: logDateTo,
      });
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [token, activeTab, logPage, logSearch, logActionFilter, logDateFrom, logDateTo, fetchActivityLogs]);

  // Auth handlers
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);

    try {
      const res = await fetch(`${SUPERADMIN_API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Invalid admin email or password.');
      }

      const data = await res.json().catch(() => ({}));
      setToken(data.token);
      setUser(data.user);
      if (rememberDevice) {
        safeStorageSet('superadmin_token', data.token);
        safeStorageSet('superadmin_user', data.user);
      } else {
        localStorage.setItem('superadmin_token', data.token);
        safeStorageSet('superadmin_user', data.user);
      }
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      if (token) {
        await fetch(`${SUPERADMIN_API_URL}/auth/logout`, {
          method: 'POST',
          headers: getHeaders(),
        });
      }
    } catch {
      // ignore
    }
    setToken(null);
    setUser(null);
    localStorage.removeItem('superadmin_token');
    localStorage.removeItem('superadmin_user');
  };

  // Trial sweep
  const handleRunTrialSweep = async () => {
    if (isRunningTrialSweep) return;
    setIsRunningTrialSweep(true);
    setActionError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/clinics/expire-trials`, {
        method: 'POST',
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Trial sweep failed.');
      showTemporarySuccess(data.message || 'Trial expiration sweep completed.');
      refreshAll();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setIsRunningTrialSweep(false);
    }
  };

  // Clinic status & subscription management
  const executeUpdateClinicStatus = async (clinicId, newStatus) => {
    setActionError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/clinics/${clinicId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to update clinic status.');
      showTemporarySuccess(
        newStatus === 'suspended'
          ? 'Clinic suspended and active staff sessions revoked.'
          : `Clinic status updated to ${newStatus}.`
      );
      refreshAll();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleOpenManageClinic = (clinic) => {
    if (!clinic) return;
    setManageError('');
    setManagingClinic(clinic);
    setManageStatus(clinic.status || 'active');
    setManagePlanId(
      clinic.subscription_plan_id
        ? String(clinic.subscription_plan_id)
        : clinic.subscription?.subscription_plan_id
        ? String(clinic.subscription.subscription_plan_id)
        : ''
    );
    setManageExtendDays('');
  };

  const handleSaveManageClinic = async (e) => {
    e.preventDefault();
    if (!managingClinic || isSavingClinic) return;
    setIsSavingClinic(true);
    setManageError('');

    const payload = { status: manageStatus };
    if (managePlanId) payload.subscription_plan_id = Number(managePlanId);
    if (manageExtendDays && Number(manageExtendDays) > 0) {
      payload.extend_trial_days = Number(manageExtendDays);
    }

    try {
      const res = await superadminFetch(
        `${SUPERADMIN_API_URL}/clinics/${managingClinic.id}/subscription`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to update clinic subscription.');

      showTemporarySuccess(`Updated ${managingClinic.clinic_name} successfully.`);
      setManagingClinic(null);
      refreshAll();
    } catch (err) {
      setManageError(err.message);
    } finally {
      setIsSavingClinic(false);
    }
  };

  const handleVerifyOwnerAccount = async (clinic) => {
    if (!clinic || isVerifyingOwner) return;
    setIsVerifyingOwner(true);
    setManageError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/clinics/${clinic.id}/owner/verify`, {
        method: 'POST',
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to verify owner account.');
      showTemporarySuccess(data.message || 'Owner account verified and activated.');
      refreshAll();
    } catch (err) {
      setManageError(err.message);
    } finally {
      setIsVerifyingOwner(false);
    }
  };

  // Owner access reset modal workflow
  const handleConfirmResetOwnerAccess = async (clinic) => {
    if (!clinic || isResettingOwner) return;
    setIsResettingOwner(true);
    setActionError('');

    try {
      const res = await superadminFetch(
        `${SUPERADMIN_API_URL}/clinics/${clinic.id}/owner/reset-password`,
        { method: 'POST' }
      );
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to reset owner access.');

      setResetTargetClinic(null);
      setResetSentResult({
        clinicName: clinic.clinic_name,
        ownerEmail: data.owner_email || clinic.owner_email || clinic.email,
        resetUrl: data.reset_url || '',
        portalLink: data.portal_link || `${window.location.origin}/login`,
        emailSent: Boolean(data.email_sent),
      });
      refreshAll();
    } catch (err) {
      setActionError(err.message);
      setResetTargetClinic(null);
    } finally {
      setIsResettingOwner(false);
    }
  };

  // Pending applications handlers
  const handleApproveApplication = async (app) => {
    setActionError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/applications/${app.id}/approve`, {
        method: 'POST',
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to approve application.');
      showTemporarySuccess(data.message || `Approved ${app.clinic_name}.`);
      refreshAll();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleRejectApplication = async (app, reason) => {
    setActionError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/applications/${app.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason || '' }),
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to reject application.');
      setRejectingApp(null);
      setRejectReason('');
      showTemporarySuccess(data.message || `Rejected ${app.clinic_name}.`);
      refreshAll();
    } catch (err) {
      setActionError(err.message);
    }
  };

  // Activity Log CSV Export
  const handleExportActivityCsv = async () => {
    if (isExportingCsv) return;
    setIsExportingCsv(true);
    setActionError('');
    try {
      const params = new URLSearchParams();
      if (logSearch.trim()) params.set('search', logSearch.trim());
      if (logActionFilter !== 'all') params.set('action', logActionFilter);
      if (logDateFrom) params.set('date_from', logDateFrom);
      if (logDateTo) params.set('date_to', logDateTo);

      const res = await superadminFetch(
        `${SUPERADMIN_API_URL}/activity-logs/export?${params.toString()}`
      );
      if (!res) return;
      if (!res.ok) throw new Error('Failed to export audit logs CSV.');

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `pivodent-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showTemporarySuccess('Audit log CSV exported.');
    } catch (err) {
      setActionError(err.message);
    } finally {
      setIsExportingCsv(false);
    }
  };

  // Plans CRUD handlers
  const handleOpenCreatePlan = () => {
    setEditingPlan(null);
    setPlanName('');
    setPlanCode('');
    setPlanPrice(0);
    setAppointmentLimit(-1);
    setStaffLimit(-1);
    setPlanFeatures('');
    setPlanError('');
    setIsPlanModalOpen(true);
  };

  const handleOpenEditPlan = (plan) => {
    setEditingPlan(plan);
    setPlanName(plan.plan_name || '');
    setPlanCode(plan.plan_code || '');
    setPlanPrice(Number(plan.monthly_price || 0));
    setAppointmentLimit(plan.appointment_limit === null ? -1 : Number(plan.appointment_limit));
    setStaffLimit(plan.staff_limit === null ? -1 : Number(plan.staff_limit));
    setPlanFeatures(normalizePlanFeaturesList(plan.features).join(', '));
    setPlanError('');
    setIsPlanModalOpen(true);
  };

  const handleSavePlan = async (e) => {
    e.preventDefault();
    if (isSavingPlan) return;
    setPlanError('');

    const featuresArray = planFeatures
      .split(/[\n,]/)
      .map((f) => f.trim())
      .filter(Boolean);

    const validation = validateWithSchema(planSchema, {
      plan_name: planName.trim(),
      plan_code: planCode.trim(),
      monthly_price: Number(planPrice),
      appointment_limit: Number(appointmentLimit),
      staff_limit: Number(staffLimit),
      features: featuresArray,
    });

    if (!validation.success) {
      const firstErr = Object.values(validation.errors || {})[0];
      setPlanError(firstErr || 'Please check the plan details.');
      return;
    }

    setIsSavingPlan(true);
    try {
      const payload = {
        ...(editingPlan ? { id: editingPlan.id } : {}),
        plan_name: planName.trim(),
        plan_code: planCode.trim(),
        monthly_price: Number(planPrice),
        appointment_limit: Number(appointmentLimit),
        staff_limit: Number(staffLimit),
        features: featuresArray.length > 0 ? featuresArray : ['Core Clinic Features'],
      };

      const res = await superadminFetch(`${SUPERADMIN_API_URL}/plans`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to save plan.');

      setIsPlanModalOpen(false);
      showTemporarySuccess(editingPlan ? 'Plan updated successfully.' : 'Plan created successfully.');
      refreshAll();
    } catch (err) {
      setPlanError(err.message);
    } finally {
      setIsSavingPlan(false);
    }
  };

  const executeDeletePlan = async (plan) => {
    if (!plan) return;
    setDeletingPlanId(plan.id);
    setActionError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/plans/${plan.id}`, {
        method: 'DELETE',
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to delete plan.');
      showTemporarySuccess(data.message || 'Plan deleted.');
      refreshAll();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setDeletingPlanId(null);
      setConfirmDeletePlan(null);
    }
  };

  // Account, Team & Announcements handlers
  const handleSaveProfile = async (newName) => {
    setIsSavingProfile(true);
    setActionError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/auth/profile`, {
        method: 'PUT',
        body: JSON.stringify({ name: newName }),
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to update profile.');
      if (data.user) {
        setUser(data.user);
        safeStorageSet('superadmin_user', data.user);
      }
      showTemporarySuccess('Administrator profile updated.');
    } catch (err) {
      setActionError(err.message);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (currentPwd, nextPwd, confirmPwd) => {
    setIsChangingPassword(true);
    setPasswordError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/auth/password`, {
        method: 'PUT',
        body: JSON.stringify({
          current_password: currentPwd,
          password: nextPwd,
          password_confirmation: confirmPwd,
        }),
      });
      if (!res) return false;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPasswordError(data.message || 'Failed to update password.');
        return false;
      }
      showTemporarySuccess('Password updated successfully.');
      return true;
    } catch (err) {
      setPasswordError(err.message);
      return false;
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/auth/sessions/${sessionId}`, {
        method: 'DELETE',
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (data.revoked_current) {
        handleLogout();
        return;
      }
      showTemporarySuccess('Session signed out.');
      fetchSessions();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleRevokeAllSessions = async () => {
    try {
      await superadminFetch(`${SUPERADMIN_API_URL}/auth/sessions`, { method: 'DELETE' });
    } catch {
      // ignore
    }
    setToken(null);
    setUser(null);
    localStorage.removeItem('superadmin_token');
    localStorage.removeItem('superadmin_user');
  };

  const handleCreateSuperadmin = async ({ name, email: adminEmail, password: adminPassword }) => {
    setIsAddingAdmin(true);
    setAdminError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/admins`, {
        method: 'POST',
        body: JSON.stringify({ name, email: adminEmail, password: adminPassword }),
      });
      if (!res) return false;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAdminError(data.message || 'Failed to create superadmin.');
        return false;
      }
      showTemporarySuccess(data.message || 'Superadmin account created.');
      fetchSuperadmins();
      return true;
    } catch (err) {
      setAdminError(err.message);
      return false;
    } finally {
      setIsAddingAdmin(false);
    }
  };

  const executeDeleteSuperadmin = async (admin) => {
    if (!admin) return;
    setActionError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/admins/${admin.id}`, {
        method: 'DELETE',
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to remove superadmin.');
      showTemporarySuccess(data.message || 'Superadmin removed.');
      fetchSuperadmins();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setDeletingAdmin(null);
    }
  };

  const handleSaveAnnouncement = async (payload) => {
    setIsSavingAnn(true);
    setAnnError('');
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/announcements`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res) return false;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAnnError(data.message || 'Failed to publish announcement.');
        return false;
      }
      showTemporarySuccess('Platform announcement published.');
      fetchAnnouncements();
      return true;
    } catch (err) {
      setAnnError(err.message);
      return false;
    } finally {
      setIsSavingAnn(false);
    }
  };

  const handleToggleAnnouncement = async (id) => {
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/announcements/${id}/toggle`, {
        method: 'POST',
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to toggle announcement.');
      showTemporarySuccess(data.message || 'Announcement updated.');
      fetchAnnouncements();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleDeleteAnnouncement = async (id) => {
    setDeletingAnnId(id);
    try {
      const res = await superadminFetch(`${SUPERADMIN_API_URL}/announcements/${id}`, {
        method: 'DELETE',
      });
      if (!res) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Failed to delete announcement.');
      showTemporarySuccess('Announcement deleted.');
      fetchAnnouncements();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setDeletingAnnId(null);
    }
  };

  // Derived Dashboard metrics
  const dashboardMetrics = useMemo(() => {
    const s = stats?.stats || {};
    const totalClinics = s.totalClinics ?? clinics.length;
    const activeCount =
      s.activeClinics ?? clinics.filter((c) => String(c.status || '').toLowerCase() === 'active').length;
    const inactiveCount =
      s.inactiveClinics ??
      clinics.filter((c) => !['active', 'trial'].includes(String(c.status || '').toLowerCase())).length;

    const seatsFromClinics = clinics.reduce((sum, c) => sum + (Number(c.staff_count) || 0), 0);
    const seatsInUse = s.seatsInUse ?? seatsFromClinics;

    const newThisMonth =
      s.newClinicsThisMonth ??
      clinics.filter((c) => {
        if (!c.created_at) return false;
        const dt = new Date(c.created_at);
        const now = new Date();
        return dt.getFullYear() === now.getFullYear() && dt.getMonth() === now.getMonth();
      }).length;

    const activePct = totalClinics > 0 ? Math.round((activeCount / totalClinics) * 100) : 0;

    let starterCount = 0;
    let growthCount = 0;
    let enterpriseCount = 0;
    clinics.forEach((c) => {
      const tier = normalizePlanTier(c.plan_name, c.plan_code);
      if (tier === 'enterprise') enterpriseCount += 1;
      else if (tier === 'growth') growthCount += 1;
      else starterCount += 1;
    });

    let monthlyTrend = stats?.monthlyNewTenants;
    if (!Array.isArray(monthlyTrend) || monthlyTrend.length === 0) {
      const now = new Date();
      monthlyTrend = [];
      for (let i = 5; i >= 0; i--) {
        const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const y = dt.getFullYear();
        const m = dt.getMonth();
        const count = clinics.filter((c) => {
          if (!c.created_at) return false;
          const cd = new Date(c.created_at);
          return cd.getFullYear() === y && cd.getMonth() === m;
        }).length;
        monthlyTrend.push({
          label: dt.toLocaleString('en-US', { month: 'short' }),
          count,
        });
      }
    }

    const recentTenants = [...clinics]
      .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
      .slice(0, 4);

    return {
      totalClinics,
      activeCount,
      inactiveCount,
      seatsInUse,
      newThisMonth,
      activePct,
      starterCount,
      growthCount,
      enterpriseCount,
      monthlyTrend,
      recentTenants,
      expiringTrials: Array.isArray(stats?.expiringTrials) ? stats.expiringTrials : [],
      estimatedMrr: Number(s.estimatedMrr || 0),
      totalPatients: Number(s.totalPatients || 0),
      totalAppointments: Number(s.totalAppointments || 0),
      activeTrials: Number(s.activeTrials ?? s.trialClinics ?? 0),
    };
  }, [stats, clinics]);

  // Filtered clinics for All Clinics tab
  const filteredClinics = useMemo(() => {
    const q = clinicSearch.trim().toLowerCase();
    return clinics.filter((c) => {
      const tier = normalizePlanTier(c.plan_name, c.plan_code);
      const statusNorm = String(c.status || '').toLowerCase();
      if (planFilter !== 'all' && tier !== planFilter) return false;
      if (statusFilter !== 'all') {
        if (statusFilter === 'inactive') {
          if (['active', 'trial', 'pending'].includes(statusNorm)) return false;
        } else if (statusNorm !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        String(c.clinic_name || '').toLowerCase().includes(q) ||
        String(c.owner_name || '').toLowerCase().includes(q) ||
        String(c.owner_email || c.email || '').toLowerCase().includes(q) ||
        String(c.address || '').toLowerCase().includes(q)
      );
    });
  }, [clinics, clinicSearch, planFilter, statusFilter]);

  const handleForgotPasswordSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginSuccess('');
    setIsSendingReset(true);
    try {
      const res = await fetch(`${SUPERADMIN_API_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Unable to send password reset link.');
      setLoginSuccess(
        data.message || 'If a superadmin account exists with that email, a reset link has been sent.'
      );
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleCompleteResetPassword = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginSuccess('');
    if (resetPasswordVal.length < 8) {
      setLoginError('New password must be at least 8 characters.');
      return;
    }
    if (resetPasswordVal !== resetConfirmVal) {
      setLoginError('Passwords do not match.');
      return;
    }
    setIsSubmittingReset(true);
    try {
      const res = await fetch(`${SUPERADMIN_API_URL}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          token: resetToken,
          email: resetEmail.trim(),
          password: resetPasswordVal,
          password_confirmation: resetConfirmVal,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Invalid or expired reset token.');

      setResetToken('');
      setResetPasswordVal('');
      setResetConfirmVal('');
      setEmail(resetEmail.trim());
      setAuthView('login');
      setLoginSuccess(data.message || 'Password reset successfully. You may now sign in.');
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, document.title, '/superadmin');
      }
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setIsSubmittingReset(false);
    }
  };

  // ────────────────────────────────────────────────────────────────────────
  // SIGN-IN / FORGOT / RESET PASSWORD SCREEN (Figma node 2163:26852)
  // ────────────────────────────────────────────────────────────────────────
  if (!token) {
    return (
      <div
        className="min-h-screen w-full bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] flex items-center justify-center p-5"
        style={DM_SANS_STYLE}
      >
        <div className="bg-white border-[0.667px] border-white/70 rounded-[28px] shadow-[0px_30px_90px_rgba(27,76,69,0.13)] w-full max-w-[550px] p-[32px] sm:p-[48px] flex flex-col">
          <div className="flex flex-col items-start w-full">
            <span className="text-[#1a8a7a] text-[12px] font-bold leading-[16px]">
              Super Administrator
            </span>
            <h1 className="pt-[8px] text-[#104645] text-[32px] font-bold leading-[48px]">
              {authView === 'forgot'
                ? 'Reset password'
                : authView === 'reset'
                ? 'Choose new password'
                : 'Welcome back'}
            </h1>
            <p className="pt-[8px] text-[#7d9290] text-[14px] font-normal leading-[20px]">
              {authView === 'forgot'
                ? 'Enter your superadmin email to receive a 60-minute password reset link.'
                : authView === 'reset'
                ? 'Set a strong new password for your PivoDent Super Admin account.'
                : 'Sign in to manage the PivoDent platform.'}
            </p>
          </div>

          {loginSuccess && (
            <div className="mt-[20px] px-[14px] py-[10px] rounded-[10px] bg-[#e1f5e9] border border-[#b7e4ca] text-[#188c60] text-[12px] font-medium">
              {loginSuccess}
            </div>
          )}

          {loginError && (
            <div className="mt-[20px] px-[14px] py-[10px] rounded-[10px] bg-[#fde9e7] border border-[#f5c7c2] text-[#b44f49] text-[12px] font-medium">
              {loginError}
            </div>
          )}

          {authView === 'forgot' ? (
            <form onSubmit={handleForgotPasswordSubmit} className="pt-[28px] flex flex-col w-full">
              <label className="flex flex-col items-start w-full">
                <span className="text-[#496964] text-[14px] font-medium leading-[20px]">
                  Superadmin email address
                </span>
                <div className="pt-[8px] w-full relative">
                  <span className="absolute left-[14px] top-[8px] h-[48px] flex items-center pointer-events-none">
                    <img src={superadminAssets.signinEmail} alt="" className="size-[17px] block" />
                  </span>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@pivodent.ph"
                    required
                    autoComplete="email"
                    className="w-full h-[48px] bg-[#fbfdfd] border-[0.667px] border-[#d8e6e3] rounded-[12px] pl-[40px] pr-[16px] text-[#104645] placeholder:text-[#a5b4b1] text-[14px] leading-[20px] focus:outline-none focus:border-[#218f84]"
                  />
                </div>
              </label>

              <div className="pt-[24px] flex flex-col gap-[12px] w-full">
                <button
                  type="submit"
                  disabled={isSendingReset}
                  className="w-full h-[40px] rounded-[10px] bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border-[0.667px] border-[#218f8a] shadow-[0px_6px_8px_rgba(36,140,135,0.18)] text-white text-[14px] font-bold leading-[20px] cursor-pointer hover:brightness-110 transition-all disabled:opacity-60"
                >
                  {isSendingReset ? 'Sending reset link...' : 'Send reset link'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthView('login');
                    setLoginError('');
                    setLoginSuccess('');
                  }}
                  className="w-full h-[38px] rounded-[10px] bg-white border-[0.667px] border-[#d6e6e4] text-[#3f6562] text-[13px] font-semibold cursor-pointer hover:bg-[#f6faf9]"
                >
                  Back to sign in
                </button>
              </div>
            </form>
          ) : authView === 'reset' ? (
            <form onSubmit={handleCompleteResetPassword} className="pt-[28px] flex flex-col w-full">
              <label className="flex flex-col items-start w-full">
                <span className="text-[#496964] text-[14px] font-medium leading-[20px]">
                  Account email
                </span>
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  required
                  className="mt-[8px] w-full h-[48px] bg-[#f4f8f7] border-[0.667px] border-[#d8e6e3] rounded-[12px] px-[16px] text-[#496964] text-[14px] focus:outline-none focus:border-[#218f84]"
                />
              </label>

              <label className="pt-[16px] flex flex-col items-start w-full">
                <span className="text-[#496964] text-[14px] font-medium leading-[20px]">
                  New password
                </span>
                <div className="pt-[8px] w-full relative">
                  <span className="absolute left-[14px] top-[8px] h-[48px] flex items-center pointer-events-none">
                    <img src={superadminAssets.signinLock} alt="" className="size-[17px] block" />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    placeholder="Minimum 8 characters"
                    minLength={8}
                    required
                    className="w-full h-[48px] bg-[#fbfdfd] border-[0.667px] border-[#d8e6e3] rounded-[12px] pl-[40px] pr-[58px] text-[#104645] placeholder:text-[#a5b4b1] text-[14px] focus:outline-none focus:border-[#218f84]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-[14px] top-[8px] h-[48px] flex items-center text-[#3d7d76] text-[10px] font-bold cursor-pointer"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </label>

              <label className="pt-[16px] flex flex-col items-start w-full">
                <span className="text-[#496964] text-[14px] font-medium leading-[20px]">
                  Confirm new password
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={resetConfirmVal}
                  onChange={(e) => setResetConfirmVal(e.target.value)}
                  placeholder="Repeat new password"
                  minLength={8}
                  required
                  className="mt-[8px] w-full h-[48px] bg-[#fbfdfd] border-[0.667px] border-[#d8e6e3] rounded-[12px] px-[16px] text-[#104645] placeholder:text-[#a5b4b1] text-[14px] focus:outline-none focus:border-[#218f84]"
                />
              </label>

              <div className="pt-[24px] flex flex-col gap-[12px] w-full">
                <button
                  type="submit"
                  disabled={isSubmittingReset}
                  className="w-full h-[40px] rounded-[10px] bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border-[0.667px] border-[#218f8a] shadow-[0px_6px_8px_rgba(36,140,135,0.18)] text-white text-[14px] font-bold leading-[20px] cursor-pointer hover:brightness-110 transition-all disabled:opacity-60"
                >
                  {isSubmittingReset ? 'Resetting password...' : 'Update password & sign in'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthView('login');
                    setLoginError('');
                    if (typeof window !== 'undefined') {
                      window.history.replaceState({}, document.title, '/superadmin');
                    }
                  }}
                  className="w-full h-[38px] rounded-[10px] bg-white border-[0.667px] border-[#d6e6e4] text-[#3f6562] text-[13px] font-semibold cursor-pointer hover:bg-[#f6faf9]"
                >
                  Back to sign in
                </button>
              </div>
            </form>
          ) : (
          <form onSubmit={handleLogin} className="pt-[32px] flex flex-col w-full">
            <label className="flex flex-col items-start w-full">
              <span className="text-[#496964] text-[14px] font-medium leading-[20px]">
                Email address
              </span>
              <div className="pt-[8px] w-full relative">
                <span className="absolute left-[14px] top-[8px] h-[48px] flex items-center pointer-events-none">
                  <img src={superadminAssets.signinEmail} alt="" className="size-[17px] block" />
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@pivodent.ph"
                  required
                  autoComplete="email"
                  className="w-full h-[48px] bg-[#fbfdfd] border-[0.667px] border-[#d8e6e3] rounded-[12px] pl-[40px] pr-[16px] text-[#104645] placeholder:text-[#a5b4b1] text-[14px] leading-[20px] focus:outline-none focus:border-[#218f84]"
                />
              </div>
            </label>

            <label className="pt-[20px] flex flex-col items-start w-full">
              <span className="text-[#496964] text-[14px] font-medium leading-[20px]">
                Password
              </span>
              <div className="pt-[8px] w-full relative">
                <span className="absolute left-[14px] top-[8px] h-[48px] flex items-center pointer-events-none">
                  <img src={superadminAssets.signinLock} alt="" className="size-[17px] block" />
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  autoComplete="current-password"
                  className="w-full h-[48px] bg-[#fbfdfd] border-[0.667px] border-[#d8e6e3] rounded-[12px] pl-[40px] pr-[58px] text-[#104645] placeholder:text-[#a5b4b1] text-[14px] leading-[20px] focus:outline-none focus:border-[#218f84]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-[14px] top-[8px] h-[48px] flex items-center text-[#3d7d76] text-[10px] font-bold leading-[15px] cursor-pointer hover:text-[#104645]"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </label>

            <div className="pt-[16px] flex items-center justify-between w-full">
              <label className="flex items-center gap-[8px] cursor-pointer select-none">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={rememberDevice}
                  onClick={() => setRememberDevice((v) => !v)}
                  className={`size-[14px] rounded-[3px] flex items-center justify-center border transition-colors ${
                    rememberDevice
                      ? 'bg-[#168b7f] border-[#168b7f]'
                      : 'bg-white border-[#a5b4b1]'
                  }`}
                >
                  {rememberDevice && (
                    <img src={superadminAssets.signinCheck} alt="" className="size-[10px] block" />
                  )}
                </button>
                <span className="text-[#66817d] text-[12px] font-normal leading-[16px]">
                  Remember this device
                </span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setForgotEmail(email);
                  setLoginError('');
                  setLoginSuccess('');
                  setAuthView('forgot');
                }}
                className="text-[#218f84] text-[12px] font-bold leading-[16px] cursor-pointer hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <div className="pt-[24px] w-full">
              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full h-[40px] rounded-[10px] bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border-[0.667px] border-[#218f8a] shadow-[0px_6px_8px_rgba(36,140,135,0.18)] text-white text-[14px] font-bold leading-[20px] cursor-pointer hover:brightness-110 transition-all disabled:opacity-60"
              >
                {isLoggingIn ? 'Signing in...' : 'Sign in'}
              </button>
            </div>
          </form>
          )}

          <p className="pt-[24px] text-[#95a6a3] text-[10px] font-normal leading-[16px] text-center">
            Access is restricted to authorized PivoDent platform administrators. All sign-in activity is monitored.
          </p>
        </div>
      </div>
    );
  }

  const headerCopy = {
    dashboard: {
      title: 'Super Admin Dashboard',
      subtitle: 'Platform overview without access to clinic or patient data.',
    },
    clinics: {
      title: 'All Clinics',
      subtitle: 'Manage clinic workspaces, owners, subscriptions, and access.',
    },
    pending: {
      title: 'Pending Applications',
      subtitle: 'Review and approve or reject incoming clinic registrations.',
    },
    activity: {
      title: 'Activity Log',
      subtitle: 'Audit trail of platform actions, plan updates, and access events.',
    },
    plans: {
      title: 'Subscription Plans',
      subtitle: 'Manage pricing tiers, seat allowances, and feature packages.',
    },
    account: {
      title: 'Account & Platform Settings',
      subtitle: 'Manage your identity, security, admin team, and broadcast announcements.',
    },
  }[activeTab] || {
    title: 'Super Admin Dashboard',
    subtitle: 'Platform overview without access to clinic or patient data.',
  };

  const navItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      activeIcon: superadminAssets.navDashboardActive,
      inactiveIcon: superadminAssets.navDashboardInactive,
    },
    {
      id: 'clinics',
      label: 'All Clinics',
      activeIcon: superadminAssets.navClinicsActive,
      inactiveIcon: superadminAssets.navClinicsInactive,
    },
    {
      id: 'pending',
      label: 'Pending Apps',
      svgType: 'pending',
      badge: pendingApplications.length > 0 ? pendingApplications.length : null,
    },
    {
      id: 'activity',
      label: 'Activity Log',
      activeIcon: superadminAssets.navActivityActive,
      inactiveIcon: superadminAssets.navActivityInactive,
    },
    {
      id: 'plans',
      label: 'Plans',
      svgType: 'plans',
    },
    {
      id: 'account',
      label: 'Settings',
      svgType: 'settings',
    },
  ];

  const adminName = user?.name || 'Super Admin';
  const adminInitials = getInitials(adminName, 'AD');

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full w-full gap-[36px] items-center px-[26px] py-[23px] bg-gradient-to-b from-black from-[23.702%] to-[#0a4a50]">
      {/* Brand Lockup */}
      <button
        type="button"
        onClick={() => {
          setActiveTab('dashboard');
          setMobileNavOpen(false);
        }}
        className="flex items-center gap-[12px] p-[8px] w-full text-left cursor-pointer"
      >
        <div className="relative h-[52px] w-[53px] rounded-[12px] border-[0.667px] border-[rgba(168,228,223,0.25)] bg-[rgba(255,255,255,0.1)] shadow-[inset_0px_2px_4px_rgba(0,0,0,0.05)] p-[3px] shrink-0 overflow-hidden">
          <img
            src={superadminAssets.pivodentLogo}
            alt="PivoDent"
            className="w-full h-full object-contain rounded-[4px] block"
          />
        </div>
        <div className="flex flex-col items-start min-w-0">
          <span className="text-white text-[14px] font-extrabold leading-[20px] tracking-[0.84px] whitespace-nowrap">
            PIVODENT
          </span>
          <span className="text-[#a7d3d0] text-[11px] font-normal leading-[15px] whitespace-nowrap">
            Platform Administration
          </span>
        </div>
      </button>

      {/* Navigation Links */}
      <div className="flex flex-1 flex-col items-start justify-between w-full min-h-0 overflow-y-auto">
        <nav className="flex flex-col gap-[10px] w-full" aria-label="Superadmin navigation">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={
                  isActive
                    ? 'w-full flex items-center justify-between gap-[12px] px-[17px] py-[11px] rounded-[5px] bg-[#bdebe8] border border-[#0f3e38] shadow-[0px_6px_9px_rgba(0,29,32,0.14)] text-[#104645] text-[14px] font-medium leading-[20px] cursor-pointer transition-all text-left'
                    : 'w-full flex items-center justify-between gap-[12px] px-[16px] py-[10px] rounded-[10px] text-[#c1dedb] hover:bg-white/5 hover:text-white text-[14px] font-medium leading-[20px] cursor-pointer transition-colors text-left'
                }
              >
                <span className="flex items-center gap-[12px] min-w-0">
                  {item.activeIcon ? (
                    <img
                      src={isActive ? item.activeIcon : item.inactiveIcon}
                      alt=""
                      className="size-[16px] shrink-0 block"
                    />
                  ) : (
                    <SidebarSvgIcon type={item.svgType} active={isActive} />
                  )}
                  <span className="whitespace-nowrap truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span
                    className={`px-[7px] py-[1px] rounded-full text-[10px] font-bold leading-[16px] ${
                      isActive ? 'bg-[#104645] text-white' : 'bg-[#fbedd8] text-[#a56e28]'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Bottom Sign Out */}
        <button
          type="button"
          onClick={handleLogout}
          className="mt-4 w-full flex items-center gap-[10px] px-[16px] py-[10px] rounded-[10px] text-white hover:bg-white/5 text-[14px] font-medium leading-[20px] cursor-pointer transition-colors shrink-0"
        >
          <img src={superadminAssets.navSignout} alt="" className="size-[16px] shrink-0 block" />
          <span className="whitespace-nowrap">Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-white flex items-stretch" style={DM_SANS_STYLE}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-[260px] shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-[260px] h-full">{renderSidebarContent()}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen bg-[#f7faf9]">
        {/* Top App Bar — matches exact height & typography of the clinic dashboard header */}
        <header
          className="flex justify-between items-center w-full px-4 md:px-[20px] py-[14px] shrink-0 sticky top-0 z-30 bg-white border-b border-[#e4eeed]"
          style={{ minHeight: 74 }}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 -ml-1 text-[#0E3F39] hover:bg-slate-100 rounded-full transition-colors cursor-pointer shrink-0"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
              </svg>
            </button>

            <div className="flex flex-col min-w-0">
              <h1 className="text-[#102f2e] text-[18px] md:text-[24px] font-normal leading-[24px] md:leading-[32px] truncate">
                {headerCopy.title}
              </h1>
              <p className="text-[#7d9290] text-[11px] md:text-[12px] font-normal leading-[14px] md:leading-[16px] truncate">
                {headerCopy.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-[8px] shrink-0">
            <button
              type="button"
              onClick={() => refreshAll()}
              title="Refresh platform data"
              aria-label="Refresh platform data"
              className="size-[34px] rounded-[10px] border border-[#dce8e6] bg-[#f8fbfa] text-[#3f6562] hover:bg-[#edf7f5] hover:text-[#104645] flex items-center justify-center cursor-pointer transition-colors"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 12a9 9 0 1 1-2.64-6.36" strokeLinecap="round" />
                <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('account')}
              title="Account & Platform Settings"
              className="flex items-center gap-[8px] shrink-0 cursor-pointer rounded-[10px] px-2 py-1 hover:bg-[#f4f8f7] transition-colors"
            >
              <div className="size-[34px] rounded-[10px] bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] flex items-center justify-center shrink-0">
                <span className="text-white text-[11px] font-bold leading-none">
                  {adminInitials}
                </span>
              </div>
              <div className="hidden sm:flex flex-col items-start gap-[1px]">
                <span className="text-[#143c3b] text-[13px] font-bold leading-[17px] whitespace-nowrap">
                  {adminName}
                </span>
                <span className="text-[#7d9290] text-[11px] font-normal leading-[14px] whitespace-nowrap">
                  Super Admin
                </span>
              </div>
            </button>
          </div>
        </header>

        {/* Feedback banners */}
        {(actionSuccess || actionError) && (
          <div className="px-[20px] pt-[14px]">
            {actionSuccess && (
              <div className="px-[14px] py-[10px] rounded-[10px] bg-[#e1f5e9] border border-[#b7e4ca] text-[#188c60] text-[12px] font-semibold flex items-center justify-between">
                <span>{actionSuccess}</span>
                <button
                  type="button"
                  onClick={() => setActionSuccess('')}
                  className="ml-4 text-[#188c60] hover:underline text-[11px] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
            {actionError && (
              <div className="px-[14px] py-[10px] rounded-[10px] bg-[#fde9e7] border border-[#f5c7c2] text-[#b44f49] text-[12px] font-semibold flex items-center justify-between">
                <span>{actionError}</span>
                <button
                  type="button"
                  onClick={() => setActionError('')}
                  className="ml-4 text-[#b44f49] hover:underline text-[11px] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        )}

        {/* Main View Router */}
        <main className="flex-1 w-full">
          {/* ─── TAB 1: DASHBOARD ───────────────────────────────────────── */}
          {activeTab === 'dashboard' && (
            <div className="flex flex-col gap-[20px] p-[20px] w-full">
              {/* Row 1: 4 KPI Cards */}
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-[20px] gap-y-[12px] w-full">
                <KpiCard
                  accentColor="#218f84"
                  label="Total clinics"
                  value={dashboardMetrics.totalClinics}
                  subtext={`+${dashboardMetrics.newThisMonth} this month`}
                  onClick={() => {
                    setStatusFilter('all');
                    setPlanFilter('all');
                    setActiveTab('clinics');
                  }}
                />
                <KpiCard
                  accentColor="#1c9a68"
                  label="Active"
                  value={dashboardMetrics.activeCount}
                  subtext={`${dashboardMetrics.activePct}% of paying subscribers`}
                  onClick={() => {
                    setStatusFilter('active');
                    setPlanFilter('all');
                    setActiveTab('clinics');
                  }}
                />
                <KpiCard
                  accentColor="#c85b55"
                  label="Inactive"
                  value={dashboardMetrics.inactiveCount}
                  subtext={
                    dashboardMetrics.inactiveCount === 1
                      ? 'Account is inactive'
                      : 'Accounts are inactive'
                  }
                  onClick={() => {
                    setStatusFilter('inactive');
                    setPlanFilter('all');
                    setActiveTab('clinics');
                  }}
                />
                <KpiCard
                  accentColor="#218f84"
                  label="Seats in use"
                  value={dashboardMetrics.seatsInUse}
                  subtext="Across all tiers"
                />
              </section>

              {/* Row 1.5: Platform Revenue & Volume Snapshot (MRR, Patients, Appointments, Trials) */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-[12px] w-full">
                <div className="bg-white border border-[#dce8e6] rounded-[12px] px-[16px] py-[13px] flex items-center justify-between gap-2 shadow-[0px_2px_5px_rgba(35,76,70,0.02)]">
                  <div className="min-w-0">
                    <p className="text-[#7d9290] text-[12px] font-medium">Estimated MRR</p>
                    <p className="text-[#104645] text-[20px] font-bold leading-[26px] pt-[2px]">
                      ₱{dashboardMetrics.estimatedMrr.toLocaleString()}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#1a8a7a] bg-[#e3f4f1] px-[8px] py-[3px] rounded-full shrink-0">
                    / mo
                  </span>
                </div>
                <div className="bg-white border border-[#dce8e6] rounded-[12px] px-[16px] py-[13px] shadow-[0px_2px_5px_rgba(35,76,70,0.02)]">
                  <p className="text-[#7d9290] text-[12px] font-medium">Total patients</p>
                  <p className="text-[#104645] text-[20px] font-bold leading-[26px] pt-[2px]">
                    {dashboardMetrics.totalPatients.toLocaleString()}
                  </p>
                </div>
                <div className="bg-white border border-[#dce8e6] rounded-[12px] px-[16px] py-[13px] shadow-[0px_2px_5px_rgba(35,76,70,0.02)]">
                  <p className="text-[#7d9290] text-[12px] font-medium">Total appointments</p>
                  <p className="text-[#104645] text-[20px] font-bold leading-[26px] pt-[2px]">
                    {dashboardMetrics.totalAppointments.toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('trial');
                    setPlanFilter('all');
                    setActiveTab('clinics');
                  }}
                  className="bg-white border border-[#dce8e6] rounded-[12px] px-[16px] py-[13px] text-left cursor-pointer hover:border-[#bdd6d2] transition-colors shadow-[0px_2px_5px_rgba(35,76,70,0.02)]"
                >
                  <p className="text-[#7d9290] text-[12px] font-medium">Active trials</p>
                  <p className="text-[#104645] text-[20px] font-bold leading-[26px] pt-[2px]">
                    {dashboardMetrics.activeTrials}
                  </p>
                </button>
              </section>

              {/* Row 2: Plan distribution & New tenants charts */}
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-[16px] w-full">
                <PlanDistributionChart
                  starterCount={dashboardMetrics.starterCount}
                  growthCount={dashboardMetrics.growthCount}
                  enterpriseCount={dashboardMetrics.enterpriseCount}
                  totalClinics={dashboardMetrics.totalClinics}
                />
                <NewTenantsLineChart data={dashboardMetrics.monthlyTrend} />
              </section>

              {/* Row 3: Recent tenants */}
              <section className="bg-white border border-[#dce8e6] rounded-[12px] px-[18px] shadow-[0px_2px_5px_rgba(35,76,70,0.03)] w-full">
                <div className="flex items-center justify-between py-[14px] border-b border-[#e9f0ef]">
                  <div className="flex flex-col items-start">
                    <h2 className="text-[#104645] text-[15px] font-semibold leading-[22px]">
                      Recent tenants
                    </h2>
                    <p className="pt-[2px] text-[#7d9290] text-[12px] font-normal leading-[16px]">
                      Newest platform workspaces
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setPlanFilter('all');
                      setActiveTab('clinics');
                    }}
                    className="text-[#218f84] text-[12px] font-bold leading-[16px] cursor-pointer hover:underline whitespace-nowrap"
                  >
                    View all →
                  </button>
                </div>

                <div className="flex flex-col w-full">
                  {dashboardMetrics.recentTenants.length === 0 ? (
                    <div className="py-[28px] text-center text-[#7d9290] text-[13px]">
                      No clinic tenants registered yet.
                    </div>
                  ) : (
                    dashboardMetrics.recentTenants.map((clinic, idx) => (
                      <div
                        key={clinic.id}
                        onClick={() => handleOpenManageClinic(clinic)}
                        className={`flex items-center gap-[12px] py-[12px] cursor-pointer hover:bg-[#fafdfc] transition-colors ${
                          idx < dashboardMetrics.recentTenants.length - 1
                            ? 'border-b border-[#e9f0ef]'
                            : ''
                        }`}
                      >
                        <div className="bg-[#e3f4f1] rounded-[8px] size-[34px] flex items-center justify-center shrink-0">
                          <span className="text-[#218f84] text-[11px] font-bold leading-none">
                            {getInitials(clinic.clinic_name, 'CL')}
                          </span>
                        </div>

                        <div className="flex flex-col items-start flex-1 min-w-0">
                          <p className="text-[#104645] text-[14px] font-medium leading-[20px] truncate w-full">
                            {clinic.clinic_name}
                          </p>
                          <p className="text-[#7d9290] text-[12px] font-normal leading-[16px] truncate w-full">
                            {clinic.owner_name || 'Clinic Owner'} · {formatShortDate(clinic.created_at)}
                          </p>
                        </div>

                        <StatusBadge status={clinic.status} />
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Row 4: Expiring Trials & Trial Sweep */}
              <ExpiringTrialsCard
                expiringTrials={dashboardMetrics.expiringTrials}
                isRunningTrialSweep={isRunningTrialSweep}
                onRunTrialSweep={handleRunTrialSweep}
                onManageClinicById={(id) => {
                  const found = clinics.find((c) => Number(c.id) === Number(id));
                  if (found) handleOpenManageClinic(found);
                }}
              />
            </div>
          )}

          {/* ─── TAB 2: ALL CLINICS ─────────────────────────────────────── */}
          {activeTab === 'clinics' && (
            <div className="flex flex-col gap-[16px] p-[20px] w-full">
              {/* Search, Status Filter & Plan Segmented Filter */}
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-[10px] w-full">
                <div className="flex-1 bg-white border border-[#dce8e6] rounded-[10px] h-[42px] px-[12px] flex items-center gap-[8px]">
                  <img src={superadminAssets.searchIcon} alt="" className="size-[16px] shrink-0 block" />
                  <input
                    type="text"
                    value={clinicSearch}
                    onChange={(e) => setClinicSearch(e.target.value)}
                    placeholder="Search clinic, owner, or location"
                    className="w-full bg-transparent text-[#104645] placeholder:text-[#9aabaa] text-[13px] leading-[20px] focus:outline-none"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className="bg-white border border-[#dce8e6] rounded-[10px] h-[42px] px-[12px] text-[#3f6562] text-[12px] font-medium focus:outline-none focus:border-[#218f84]"
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="pending">Pending</option>
                  <option value="inactive">Inactive / Suspended</option>
                </select>

                <div className="bg-[#e0eeeb] p-[4px] rounded-[10px] flex items-center shrink-0 overflow-x-auto h-[42px]">
                  {[
                    { key: 'all', label: 'All' },
                    { key: 'starter', label: 'Starter' },
                    { key: 'growth', label: 'Growth' },
                    { key: 'enterprise', label: 'Enterprise' },
                  ].map((tab) => {
                    const active = planFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setPlanFilter(tab.key)}
                        className={`h-[34px] px-[12px] rounded-[7px] text-[12px] font-medium leading-[16px] cursor-pointer whitespace-nowrap transition-all ${
                          active
                            ? 'bg-white text-[#1a8a7a] shadow-[0px_1px_2.5px_rgba(36,75,71,0.13)]'
                            : 'text-[#617b78] hover:text-[#104645]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {(clinicSearch || statusFilter !== 'all' || planFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setClinicSearch('');
                      setStatusFilter('all');
                      setPlanFilter('all');
                    }}
                    className="h-[42px] px-[12px] rounded-[10px] bg-white border border-[#dce8e6] text-[#7d9290] hover:text-[#104645] text-[12px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Clinics Table */}
              <div className="bg-white border border-[#dce8e6] rounded-[12px] overflow-x-auto w-full shadow-[0px_2px_5px_rgba(35,76,70,0.03)]">
                <table className="w-full min-w-[960px] border-collapse">
                  <thead>
                    <tr className="bg-[#f4f8f7]">
                      <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase w-[240px]">
                        Clinic
                      </th>
                      <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase w-[205px]">
                        Owner
                      </th>
                      <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase w-[110px]">
                        Plan
                      </th>
                      <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase w-[105px]">
                        Status
                      </th>
                      <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase w-[165px]">
                        Seats used / allowed
                      </th>
                      <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase w-[120px]">
                        Created
                      </th>
                      <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClinics.length === 0 ? (
                      <tr className="border-t border-[#e8efee]">
                        <td colSpan={7} className="py-[36px] text-center text-[#7d9290] text-[13px]">
                          No clinics match your current search or filter.
                        </td>
                      </tr>
                    ) : (
                      filteredClinics.map((clinic) => {
                        const usedSeats = Number(clinic.staff_count) || 0;
                        const rawLimit = clinic.staff_limit;
                        const isUnlimited =
                          rawLimit === null ||
                          rawLimit === undefined ||
                          Number(rawLimit) < 0 ||
                          normalizePlanTier(clinic.plan_name, clinic.plan_code) === 'enterprise';
                        const seatLimit = isUnlimited ? null : Math.max(1, Number(rawLimit));
                        const fillPct = isUnlimited
                          ? Math.min(76, Math.max(18, usedSeats * 4))
                          : Math.min(100, Math.round((usedSeats / seatLimit) * 100));
                        const isNearLimit = !isUnlimited && fillPct >= 85;

                        return (
                          <tr
                            key={clinic.id}
                            className="border-t border-[#e8efee] hover:bg-[#fafdfc] transition-colors"
                          >
                            <td className="px-[16px] py-[13px] align-middle">
                              <button
                                type="button"
                                onClick={() => handleOpenManageClinic(clinic)}
                                className="text-left cursor-pointer group"
                              >
                                <p className="text-[#104645] text-[14px] font-semibold leading-[20px] group-hover:text-[#17877d] transition-colors flex items-center gap-[6px]">
                                  <span>{clinic.clinic_name}</span>
                                  {clinic.fb_connected && (
                                    <span
                                      title={clinic.fb_page_name ? `Messenger: ${clinic.fb_page_name}` : 'Messenger connected'}
                                      className="inline-flex items-center px-[6px] py-[1px] rounded-full bg-[#e3f4f1] text-[#17877d] text-[10px] font-bold"
                                    >
                                      FB
                                    </span>
                                  )}
                                </p>
                                <p className="pt-[2px] text-[#7d9290] text-[12px] font-normal leading-[16px] truncate max-w-[215px]">
                                  {clinic.address || 'No location set'}
                                </p>
                              </button>
                            </td>

                            <td className="px-[16px] py-[13px] align-middle">
                              <p className="text-[#104645] text-[13px] font-medium leading-[18px]">
                                {clinic.owner_name || 'Clinic Owner'}
                              </p>
                              <p className="pt-[2px] text-[#7d9290] text-[12px] font-normal leading-[16px] truncate max-w-[190px]">
                                {clinic.owner_email || clinic.email || '—'}
                              </p>
                            </td>

                            <td className="px-[16px] py-[13px] align-middle">
                              <PlanBadge plan={clinic.plan_name} code={clinic.plan_code} />
                            </td>

                            <td className="px-[16px] py-[13px] align-middle">
                              <StatusBadge status={clinic.status} />
                            </td>

                            <td className="px-[16px] py-[13px] align-middle">
                              <div className="flex items-center gap-[4px] text-[#104645] text-[13px] font-medium leading-[18px]">
                                <span>{usedSeats} /</span>
                                {isUnlimited ? (
                                  <img
                                    src={superadminAssets.infinityIcon}
                                    alt="Unlimited"
                                    className="w-[12px] h-[13px] block"
                                  />
                                ) : (
                                  <span>{seatLimit}</span>
                                )}
                              </div>
                              <div className="pt-[6px]">
                                <div className="w-[96px] h-[6px] rounded-full bg-[#e2ebe9] overflow-hidden">
                                  <div
                                    className="h-[6px] rounded-full transition-all"
                                    style={{
                                      width: `${fillPct}%`,
                                      backgroundColor: isNearLimit ? '#cf8b24' : '#38a69b',
                                    }}
                                  />
                                </div>
                              </div>
                            </td>

                            <td className="px-[16px] py-[13px] align-middle text-[#718884] text-[12px] font-normal leading-[16px] whitespace-nowrap">
                              {formatShortDate(clinic.created_at)}
                            </td>

                            <td className="px-[16px] py-[13px] align-middle">
                              <div className="flex items-center gap-[8px]">
                                <button
                                  type="button"
                                  onClick={() => setResetTargetClinic(clinic)}
                                  className="border border-[#dce8e6] rounded-[7px] px-[10px] py-[6px] text-[#54736f] text-[11px] font-semibold leading-[14px] cursor-pointer hover:bg-[#f2f7f6] transition-colors whitespace-nowrap"
                                >
                                  Reset access
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenManageClinic(clinic)}
                                  className="border border-[#cde2df] bg-[#f4faf9] rounded-[7px] px-[10px] py-[6px] text-[#177a71] text-[11px] font-semibold leading-[14px] cursor-pointer hover:bg-[#e5f4f2] transition-colors whitespace-nowrap"
                                >
                                  Manage
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ─── TAB 3: PENDING APPLICATIONS ────────────────────────────── */}
          {activeTab === 'pending' && (
            <PendingApplicationsView
              pendingApplications={pendingApplications}
              onApprove={handleApproveApplication}
              onRejectClick={(app) => {
                setRejectingApp(app);
                setRejectReason('');
              }}
              PlanBadge={PlanBadge}
              StatusBadge={StatusBadge}
            />
          )}

          {/* ─── TAB 4: ACTIVITY LOG ────────────────────────────────────── */}
          {activeTab === 'activity' && (
            <div className="flex flex-col gap-[14px] p-[20px] w-full">
              <div className="flex flex-wrap items-center gap-[10px] w-full">
                <div className="flex-1 min-w-[220px] bg-white border border-[#dce8e6] rounded-[10px] h-[42px] px-[12px] flex items-center gap-[8px]">
                  <img src={superadminAssets.searchIcon} alt="" className="size-[16px] shrink-0 block" />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => {
                      setLogSearch(e.target.value);
                      setLogPage(1);
                    }}
                    placeholder="Search audit actions or keyword..."
                    className="w-full bg-transparent text-[#104645] placeholder:text-[#9aabaa] text-[13px] leading-[20px] focus:outline-none"
                  />
                </div>

                <select
                  value={logActionFilter}
                  onChange={(e) => {
                    setLogActionFilter(e.target.value);
                    setLogPage(1);
                  }}
                  aria-label="Filter by action"
                  className="h-[42px] rounded-[10px] border border-[#dce8e6] bg-white px-[12px] text-[#3f6562] text-[12px] font-medium focus:outline-none focus:border-[#218f84]"
                >
                  <option value="all">All actions</option>
                  {availableLogActions.map((act) => (
                    <option key={act} value={act}>
                      {formatActionLabel(act)}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  value={logDateFrom}
                  onChange={(e) => {
                    setLogDateFrom(e.target.value);
                    setLogPage(1);
                  }}
                  aria-label="From date"
                  className="h-[42px] rounded-[10px] border border-[#dce8e6] bg-white px-[10px] text-[#3f6562] text-[12px] focus:outline-none focus:border-[#218f84]"
                />
                <input
                  type="date"
                  value={logDateTo}
                  onChange={(e) => {
                    setLogDateTo(e.target.value);
                    setLogPage(1);
                  }}
                  aria-label="To date"
                  className="h-[42px] rounded-[10px] border border-[#dce8e6] bg-white px-[10px] text-[#3f6562] text-[12px] focus:outline-none focus:border-[#218f84]"
                />

                {(logSearch || logActionFilter !== 'all' || logDateFrom || logDateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogSearch('');
                      setLogActionFilter('all');
                      setLogDateFrom('');
                      setLogDateTo('');
                      setLogPage(1);
                    }}
                    className="h-[42px] px-[12px] rounded-[10px] bg-white border border-[#dce8e6] text-[#7d9290] hover:text-[#104645] text-[12px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}

                <button
                  type="button"
                  disabled={isExportingCsv}
                  onClick={handleExportActivityCsv}
                  className="h-[42px] px-[14px] rounded-[10px] bg-white border border-[#dce8e6] text-[#104645] text-[12px] font-semibold cursor-pointer hover:bg-[#f4f8f7] disabled:opacity-50 whitespace-nowrap"
                >
                  {isExportingCsv ? 'Exporting...' : 'Export CSV'}
                </button>
              </div>

              <div className="bg-white border border-[#dce8e6] rounded-[12px] overflow-hidden w-full shadow-[0px_2px_5px_rgba(35,76,70,0.03)]">
                {activityLogs.length === 0 ? (
                  <div className="py-[40px] text-center text-[#7d9290] text-[13px]">
                    No audit activity logs found.
                  </div>
                ) : (
                  activityLogs.map((log, idx) => (
                    <div
                      key={log.id || idx}
                      className={`p-[16px] grid grid-cols-1 md:grid-cols-[210px_1fr_160px] gap-[8px] items-center ${
                        idx < activityLogs.length - 1 ? 'border-b border-[#e8efee]' : ''
                      }`}
                    >
                      <div className="flex flex-col items-start min-w-0">
                        <p className="text-[#1a8a7a] text-[13px] font-semibold leading-[18px] truncate max-w-full">
                          {formatActionLabel(log.action)}
                        </p>
                        {log.admin && (
                          <p className="pt-[2px] text-[#7d9290] text-[11px] font-normal leading-[16px] truncate max-w-full">
                            by {log.admin}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col items-start min-w-0">
                        <p className="text-[#104645] text-[13px] font-semibold leading-[18px] truncate max-w-full">
                          {log.target || 'Platform Core'}
                        </p>
                        <p className="pt-[2px] text-[#6d8581] text-[12px] font-normal leading-[16px] truncate max-w-full">
                          {log.detail || '—'}
                        </p>
                      </div>

                      <div className="flex items-center md:justify-end">
                        <p className="text-[#7d9290] text-[12px] font-normal leading-[16px] md:text-right whitespace-nowrap">
                          {formatAuditTimestamp(log.timestamp)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {logMeta.last_page > 1 && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[#7d9290] text-[12px]">
                    Page {logMeta.current_page} of {logMeta.last_page} ({logMeta.total} total)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={logPage <= 1}
                      onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-[8px] border border-[#dce8e6] text-[#3f6562] text-[12px] font-medium disabled:opacity-40 cursor-pointer hover:bg-[#f4f8f7]"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={logPage >= logMeta.last_page}
                      onClick={() => setLogPage((p) => Math.min(logMeta.last_page, p + 1))}
                      className="px-3 py-1.5 rounded-[8px] border border-[#dce8e6] text-[#3f6562] text-[12px] font-medium disabled:opacity-40 cursor-pointer hover:bg-[#f4f8f7]"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── TAB 5: SUBSCRIPTION PLANS ──────────────────────────────── */}
          {activeTab === 'plans' && (
            <SubscriptionPlansView
              plans={plans}
              deletingPlanId={deletingPlanId}
              onCreatePlan={handleOpenCreatePlan}
              onEditPlan={handleOpenEditPlan}
              onDeletePlan={(plan) => setConfirmDeletePlan(plan)}
              PlanBadge={PlanBadge}
            />
          )}

          {/* ─── TAB 6: ACCOUNT & PLATFORM SETTINGS ─────────────────────── */}
          {activeTab === 'account' && (
            <AccountSecurityView
              user={user}
              sessions={sessions}
              lastLoginAt={lastLoginAt}
              onSaveProfile={handleSaveProfile}
              isSavingProfile={isSavingProfile}
              onChangePassword={handleChangePassword}
              isChangingPassword={isChangingPassword}
              passwordError={passwordError}
              onRevokeSession={handleRevokeSession}
              onRevokeAllSessions={handleRevokeAllSessions}
              onSignOut={handleLogout}
              superadmins={superadmins}
              onCreateSuperadmin={handleCreateSuperadmin}
              isAddingAdmin={isAddingAdmin}
              adminError={adminError}
              onDeleteSuperadmin={(admin) => setDeletingAdmin(admin)}
              announcements={announcements}
              onSaveAnnouncement={handleSaveAnnouncement}
              isSavingAnn={isSavingAnn}
              annError={annError}
              onToggleAnnouncement={handleToggleAnnouncement}
              onDeleteAnnouncement={handleDeleteAnnouncement}
              deletingAnnId={deletingAnnId}
            />
          )}
        </main>
      </div>

      {/* Reset Owner Access Confirmation Modal */}
      <ResetAccessConfirmModal
        clinic={resetTargetClinic}
        isSubmitting={isResettingOwner}
        onCancel={() => setResetTargetClinic(null)}
        onConfirm={handleConfirmResetOwnerAccess}
      />

      {/* New Credentials Sent Modal */}
      <ResetAccessSentModal
        result={resetSentResult}
        onClose={() => setResetSentResult(null)}
      />

      {/* Manage Clinic Status, Plan, Trial Extension & Owner Support Modal */}
      {managingClinic && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)]"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-[16px] p-[24px] w-full max-w-[500px] shadow-[0px_25px_25px_rgba(0,0,0,0.25)] max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-[#104645] text-[18px] font-semibold leading-[26px]">
                  Manage {managingClinic.clinic_name}
                </h2>
                <p className="pt-[2px] text-[#7d9290] text-[12px] leading-[16px]">
                  Update workspace status, subscription tier, trial duration, or owner access
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagingClinic(null)}
                className="p-[6px] rounded-[8px] hover:bg-[#f2f7f6] cursor-pointer"
              >
                <img src={superadminAssets.modalClose} alt="" className="size-[18px] block" />
              </button>
            </div>

            {manageError && (
              <div className="mt-4 px-3 py-2 rounded-[8px] bg-[#fde9e7] text-[#b44f49] text-[12px] font-medium">
                {manageError}
              </div>
            )}

            {/* Clinic Usage & Integration Snapshot */}
            <div className="mt-[16px] grid grid-cols-2 sm:grid-cols-4 gap-[8px]">
              <div className="bg-[#f4f8f7] rounded-[8px] px-[10px] py-[8px]">
                <p className="text-[#6d8581] text-[10px] font-bold uppercase">Patients</p>
                <p className="text-[#104645] text-[14px] font-bold pt-[2px]">
                  {Number(managingClinic.patients_count || 0).toLocaleString()}
                </p>
              </div>
              <div className="bg-[#f4f8f7] rounded-[8px] px-[10px] py-[8px]">
                <p className="text-[#6d8581] text-[10px] font-bold uppercase">Appointments</p>
                <p className="text-[#104645] text-[14px] font-bold pt-[2px]">
                  {Number(managingClinic.appointments_count || 0).toLocaleString()}
                </p>
              </div>
              <div className="bg-[#f4f8f7] rounded-[8px] px-[10px] py-[8px]">
                <p className="text-[#6d8581] text-[10px] font-bold uppercase">This month</p>
                <p className="text-[#104645] text-[14px] font-bold pt-[2px]">
                  {Number(managingClinic.appointments_this_month || 0).toLocaleString()}
                </p>
              </div>
              <div className="bg-[#f4f8f7] rounded-[8px] px-[10px] py-[8px]">
                <p className="text-[#6d8581] text-[10px] font-bold uppercase">Messenger</p>
                <p
                  className={`text-[12px] font-bold pt-[3px] truncate ${
                    managingClinic.fb_connected ? 'text-[#188c60]' : 'text-[#7d9290]'
                  }`}
                  title={managingClinic.fb_page_name || ''}
                >
                  {managingClinic.fb_connected ? 'Connected' : 'Not linked'}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveManageClinic} className="pt-[16px] flex flex-col gap-[14px]">
              <label className="flex flex-col gap-[5px]">
                <span className="text-[#496964] text-[12px] font-medium">Workspace status</span>
                <select
                  value={manageStatus}
                  onChange={(e) => setManageStatus(e.target.value)}
                  className="h-[40px] rounded-[10px] border-[0.667px] border-[#dce8e6] bg-[#fbfdfd] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
                >
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="suspended">Inactive / Suspended</option>
                  <option value="expired">Expired</option>
                  <option value="pending">Pending</option>
                </select>
              </label>

              {plans.length > 0 && (
                <label className="flex flex-col gap-[5px]">
                  <span className="text-[#496964] text-[12px] font-medium">Subscription plan</span>
                  <select
                    value={managePlanId}
                    onChange={(e) => setManagePlanId(e.target.value)}
                    className="h-[40px] rounded-[10px] border-[0.667px] border-[#dce8e6] bg-[#fbfdfd] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
                  >
                    <option value="">Keep current plan</option>
                    {plans.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.plan_name} (₱{Number(p.monthly_price || 0).toLocaleString()}/mo)
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex flex-col gap-[5px]">
                <span className="text-[#496964] text-[12px] font-medium">
                  Extend trial (days, optional)
                </span>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={manageExtendDays}
                  onChange={(e) => setManageExtendDays(e.target.value)}
                  placeholder="e.g. 14"
                  className="h-[40px] rounded-[10px] border-[0.667px] border-[#dce8e6] bg-[#fbfdfd] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
                />
              </label>

              {/* Tier-2 Owner Support & Quick Status Actions */}
              <div className="bg-[#f8fbfa] border border-[#dfeae8] rounded-[12px] p-[12px] flex flex-col gap-[8px]">
                <span className="text-[#6d8581] text-[11px] font-bold uppercase tracking-wider">
                  Owner &amp; access controls ({managingClinic.owner_email || managingClinic.email})
                </span>
                <div className="flex flex-wrap items-center gap-[8px]">
                  <button
                    type="button"
                    disabled={isVerifyingOwner}
                    onClick={() => handleVerifyOwnerAccount(managingClinic)}
                    className="bg-white border border-[#dce8e6] rounded-[8px] px-[12px] py-[6px] text-[#1a8a7a] text-[12px] font-semibold cursor-pointer hover:bg-[#edf7f5] disabled:opacity-50"
                  >
                    {isVerifyingOwner ? 'Verifying...' : 'Verify & activate owner'}
                  </button>
                  {String(managingClinic.status || '').toLowerCase() === 'active' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const target = managingClinic;
                        setManagingClinic(null);
                        setConfirmSuspendClinic(target);
                      }}
                      className="bg-[#fff7f6] border border-[#f1d0cd] rounded-[8px] px-[12px] py-[6px] text-[#bd534d] text-[12px] font-semibold cursor-pointer hover:bg-[#fdeceb]"
                    >
                      Suspend clinic
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const target = managingClinic;
                        setManagingClinic(null);
                        executeUpdateClinicStatus(target.id, 'active');
                      }}
                      className="bg-[#e1f5e9] border border-[#b7e4ca] rounded-[8px] px-[12px] py-[6px] text-[#188c60] text-[12px] font-semibold cursor-pointer hover:brightness-95"
                    >
                      Activate clinic
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-[8px] pt-[6px]">
                <button
                  type="button"
                  onClick={() => setManagingClinic(null)}
                  className="bg-white border-[0.667px] border-[#d6e6e4] rounded-[10px] h-[40px] px-[15px] text-[#3f6562] text-[14px] font-bold cursor-pointer hover:bg-[#f6faf9]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingClinic}
                  className="bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border-[0.667px] border-[#218f8a] rounded-[10px] h-[40px] px-[15px] text-white text-[14px] font-bold shadow-[0px_6px_8px_rgba(36,140,135,0.18)] cursor-pointer hover:brightness-110 disabled:opacity-60"
                >
                  {isSavingClinic ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Plan Create / Edit Modal */}
      <PlanFormModal
        isOpen={isPlanModalOpen}
        editingPlan={editingPlan}
        planName={planName}
        setPlanName={setPlanName}
        planCode={planCode}
        setPlanCode={setPlanCode}
        planPrice={planPrice}
        setPlanPrice={setPlanPrice}
        appointmentLimit={appointmentLimit}
        setAppointmentLimit={setAppointmentLimit}
        staffLimit={staffLimit}
        setStaffLimit={setStaffLimit}
        planFeatures={planFeatures}
        setPlanFeatures={setPlanFeatures}
        planError={planError}
        isSavingPlan={isSavingPlan}
        onClose={() => setIsPlanModalOpen(false)}
        onSubmit={handleSavePlan}
      />

      {/* Reject Application Modal */}
      <RejectApplicationModal
        app={rejectingApp}
        reason={rejectReason}
        setReason={setRejectReason}
        onCancel={() => setRejectingApp(null)}
        onConfirm={handleRejectApplication}
      />

      {/* Confirmations */}
      <ConfirmModal
        isOpen={Boolean(confirmSuspendClinic)}
        title={`Suspend ${confirmSuspendClinic?.clinic_name || 'clinic'}?`}
        message="This will immediately suspend the clinic workspace and sign out all active clinic staff sessions."
        confirmText="Suspend Clinic"
        type="danger"
        onCancel={() => setConfirmSuspendClinic(null)}
        onConfirm={() => {
          const target = confirmSuspendClinic;
          setConfirmSuspendClinic(null);
          if (target) executeUpdateClinicStatus(target.id, 'suspended');
        }}
      />

      <ConfirmModal
        isOpen={Boolean(confirmDeletePlan)}
        title={`Delete ${confirmDeletePlan?.plan_name || 'plan'}?`}
        message="This subscription plan will be permanently deleted if no clinics are currently assigned to it."
        confirmText="Delete Plan"
        type="danger"
        onCancel={() => setConfirmDeletePlan(null)}
        onConfirm={() => executeDeletePlan(confirmDeletePlan)}
      />

      <ConfirmModal
        isOpen={Boolean(deletingAdmin)}
        title={`Remove ${deletingAdmin?.email || 'superadmin'}?`}
        message="This administrator will immediately lose superadmin console access and active tokens will be revoked."
        confirmText="Remove Admin"
        type="danger"
        onCancel={() => setDeletingAdmin(null)}
        onConfirm={() => executeDeleteSuperadmin(deletingAdmin)}
      />
    </div>
  );
}
