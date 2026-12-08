import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  getNotifications as apiGetNotifications,
  markNotificationRead as apiMarkNotificationRead,
  markAllNotificationsRead as apiMarkAllNotificationsRead,
  clearNotifications as apiClearNotifications,
} from '../api';

const NotificationContext = createContext();

const MAX_KNOWN_IDS = 500;

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const isFirstLoadRef = useRef(true);
  const knownIdsRef = useRef(new Set());
  const inFlightRef = useRef(false);
  const lastFetchedAtRef = useRef(0);
  const abortControllerRef = useRef(null);
  const notificationsRef = useRef(notifications);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  // Add toast alert to stack
  const showToast = useCallback((message, type = 'info', duration = 4000) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type, duration }]);
  }, []);

  // Remove toast from stack
  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Fetch notifications from backend
  const fetchLiveNotifications = useCallback(async (isBackground = false, force = false) => {
    const token = localStorage.getItem('token');
    if (!token || inFlightRef.current) return;
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      if (
        p.startsWith('/book') ||
        p.startsWith('/superadmin') ||
        p === '/login' ||
        p === '/register' ||
        p === '/privacy-policy' ||
        p === '/terms-of-service'
      ) {
        return;
      }
    }
    if (!force && typeof document !== 'undefined' && document.hidden) return;
    const nowMs = Date.now();
    if (!force && isBackground && nowMs - lastFetchedAtRef.current < 20000) return;

    inFlightRef.current = true;
    lastFetchedAtRef.current = nowMs;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const data = await apiGetNotifications({ signal: controller.signal });
      if (controller.signal.aborted) return;

      if (data && Array.isArray(data.notifications)) {
        // Detect new incoming pending appointments to alert staff in real-time
        if (!isFirstLoadRef.current) {
          const newPendings = data.notifications.filter(
            (n) => n.type === 'appointment_pending' && !knownIdsRef.current.has(n.id)
          );
          newPendings.forEach((p) => {
            showToast(`🔔 ${p.title}: ${p.description}`, 'warning', 6000);
          });
        }

        // Update known IDs with bounded cap
        data.notifications.forEach((n) => knownIdsRef.current.add(n.id));
        if (knownIdsRef.current.size > MAX_KNOWN_IDS) {
          const trimmed = Array.from(knownIdsRef.current).slice(-MAX_KNOWN_IDS);
          knownIdsRef.current = new Set(trimmed);
        }
        isFirstLoadRef.current = false;

        // Allow empty [] from backend to clear stale notifications
        setNotifications(data.notifications);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      console.warn('Could not sync notifications from backend:', err.message);
    } finally {
      inFlightRef.current = false;
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (!controller.signal.aborted && !isBackground) {
        setIsLoading(false);
      }
    }
  }, [showToast]);

  // Reset notifications on unauthorized or logout events to prevent cross-user leakage
  useEffect(() => {
    const resetNotificationsState = () => {
      abortControllerRef.current?.abort();
      inFlightRef.current = false;
      knownIdsRef.current = new Set();
      isFirstLoadRef.current = true;
      setNotifications([]);
    };

    window.addEventListener('pivodent:unauthorized', resetNotificationsState);
    window.addEventListener('pivodent:logout', resetNotificationsState);
    return () => {
      window.removeEventListener('pivodent:unauthorized', resetNotificationsState);
      window.removeEventListener('pivodent:logout', resetNotificationsState);
    };
  }, []);

    // Initial load and periodic polling
  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('token');
    if (token) {
      Promise.resolve().then(() => {
        if (active) fetchLiveNotifications(true, true);
      });
    }

    // Poll every 45 seconds when tab is visible for new appointment notifications
    const interval = setInterval(() => {
      const currentToken = localStorage.getItem('token');
      if (currentToken) {
        fetchLiveNotifications(true, false);
      }
    }, 45000);

    // Throttled re-check when the user focuses the window
    const handleFocus = () => {
      const currentToken = localStorage.getItem('token');
      if (currentToken) {
        fetchLiveNotifications(true, false);
      }
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      abortControllerRef.current?.abort();
      inFlightRef.current = false;
    };
  }, [fetchLiveNotifications]);

  // Update a single notification in local state
  const updateNotification = useCallback((id, patch) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...patch } : n))
    );
  }, []);

  // Add persistent notification locally and show toast
  const addNotification = useCallback((title, description, type = 'info', icon = 'notifications', actionTab = null, appointmentId = null) => {
    if (appointmentId && notificationsRef.current.some((n) => n.appointmentId === appointmentId)) {
      return;
    }

    const id = 'local_' + Math.random().toString(36).substring(2, 9);
    const newNotif = {
      id,
      title,
      description,
      time: new Date().toISOString(),
      type,
      read: false,
      icon,
      actionTab,
      appointmentId,
    };

    setNotifications((prev) => {
      if (appointmentId && prev.some((n) => n.appointmentId === appointmentId)) {
        return prev;
      }
      return [newNotif, ...prev];
    });

    let toastType = 'info';
    if (type === 'appointment_approved' || type === 'success') toastType = 'success';
    if (type === 'appointment_cancelled' || type === 'error') toastType = 'error';
    if (type === 'appointment_pending' || type === 'warning') toastType = 'warning';

    showToast(`${title}: ${description}`, toastType);
  }, [showToast]);

  // Mark single as read
  const markAsRead = useCallback(async (id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    try {
      await apiMarkNotificationRead(id);
    } catch (e) {
      console.warn('Error marking notification read on server:', e);
    }
  }, []);

  // Mark all as read
  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    showToast('All notifications marked as read', 'success');
    try {
      await apiMarkAllNotificationsRead();
    } catch (e) {
      console.warn('Error marking all notifications read on server:', e);
    }
  }, [showToast]);

  // Clear all
  const clearAll = useCallback(async () => {
    setNotifications([]);
    showToast('Notifications history cleared', 'info');
    try {
      await apiClearNotifications();
    } catch (e) {
      console.warn('Error clearing notifications on server:', e);
    }
  }, [showToast]);

  // Unread count
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        isLoading,
        showToast,
        addNotification,
        updateNotification,
        markAsRead,
        markAllAsRead,
        clearAll,
        refreshNotifications: () => fetchLiveNotifications(true, true),
        toasts,
      }}
    >
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </NotificationContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}

// ─── Toast Container & Item Components ──────────────────────────────────────────
function ToastContainer({ toasts, onRemove }) {
  return (
    <>
      <style>{`
        .toasts-stack-container {
          position: fixed;
          bottom: 24px;
          right: 24px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          z-index: 9999;
          pointer-events: none;
          max-width: 380px;
          width: calc(100% - 48px);
        }
        .toast-item {
          pointer-events: auto;
          background: rgba(255, 255, 255, 0.85);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(255, 255, 255, 0.4);
          box-shadow: 0 10px 30px rgba(0, 78, 71, 0.08);
          border-left: 4px solid var(--toast-accent);
          transform-origin: bottom right;
          animation: toastSlideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          transition: all 0.3s ease;
        }
        .toast-item.dismissing {
          animation: toastSlideOut 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @keyframes toastSlideIn {
          from {
            transform: translateX(80px) scale(0.9);
            opacity: 0;
          }
          to {
            transform: translateX(0) scale(1);
            opacity: 1;
          }
        }
        @keyframes toastSlideOut {
          from {
            transform: translateX(0) scale(1);
            opacity: 1;
          }
          to {
            transform: translateX(80px) scale(0.9);
            opacity: 0;
          }
        }
        .toast-progress-bar {
          position: absolute;
          bottom: 0;
          left: 0;
          height: 3px;
          background: var(--toast-accent);
          opacity: 0.6;
          animation: toastProgress linear forwards;
        }
        @keyframes toastProgress {
          from { width: 100%; }
          to { width: 0%; }
        }
      `}</style>
      <div className="toasts-stack-container">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onRemove={onRemove} />
        ))}
      </div>
    </>
  );
}

function ToastItem({ toast, onRemove }) {
  const [isDismissing, setIsDismissing] = useState(false);
  const dismissTimerRef = useRef(null);

  const handleClose = useCallback(() => {
    setIsDismissing(true);
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = setTimeout(() => onRemove(toast.id), 250);
  }, [toast.id, onRemove]);

  useEffect(() => {
    const timer = setTimeout(handleClose, toast.duration);
    return () => {
      clearTimeout(timer);
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
    };
  }, [toast.duration, handleClose]);

  const config = {
    success: { accent: '#006a61', bgIcon: '#e5f6f4', colorIcon: '#004e47', icon: 'check_circle' },
    error: { accent: '#ba1a1a', bgIcon: '#ffdad6', colorIcon: '#ba1a1a', icon: 'error' },
    warning: { accent: '#d97706', bgIcon: '#fef3c7', colorIcon: '#b45309', icon: 'warning' },
    info: { accent: '#556379', bgIcon: '#eff4ff', colorIcon: '#3a485c', icon: 'info' }
  }[toast.type] || { accent: '#004e47', bgIcon: '#e5f6f4', colorIcon: '#004e47', icon: 'info' };

  return (
    <div
      className={`toast-item ${isDismissing ? 'dismissing' : ''} p-4 rounded-xl flex items-start gap-3 relative overflow-hidden`}
      style={{ '--toast-accent': config.accent }}
    >
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: config.bgIcon }}
      >
        <span
          className="material-symbols-outlined"
          style={{ fontSize: '18px', fontVariationSettings: "'FILL' 1", color: config.colorIcon }}
        >
          {config.icon}
        </span>
      </div>

      <div className="flex-1 min-w-0 pr-4">
        <p className="text-xs font-semibold leading-relaxed text-on-background wrap-break-word">
          {toast.message}
        </p>
      </div>

      <button
        onClick={handleClose}
        className="absolute top-3 right-3 text-on-surface-variant/40 hover:text-on-surface hover:bg-black/5 rounded p-0.5 transition-colors cursor-pointer"
      >
        <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>close</span>
      </button>

      <div
        className="toast-progress-bar"
        style={{ animationDuration: `${toast.duration}ms` }}
      />
    </div>
  );
}
