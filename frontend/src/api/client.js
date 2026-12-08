import { clearStorageByPrefix } from '../utils/storage';

export const PRODUCTION_API_ORIGIN = 'https://pivodent-saas-clinic-system.onrender.com';

export const resolveApiOrigin = () => {
  const raw = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '';
  if (raw) {
    return raw
      .replace(/\/api(\/dashboard|\/superadmin|\/public\/clinics)?\/?$/, '')
      .replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname.endsWith('.vercel.app')) {
      return PRODUCTION_API_ORIGIN;
    }
    if (window.location.port === '5173' || (hostname !== 'localhost' && hostname !== '127.0.0.1')) {
      return '';
    }
    return `http://${hostname}:8000`;
  }
  return '';
};

export const API_ROOT = `${resolveApiOrigin()}/api`;
export const BASE_URL = `${API_ROOT}/dashboard`;

export function getHeaders(customHeaders = {}) {
  const token = localStorage.getItem('token');
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'ngrok-skip-browser-warning': 'true',
    ...customHeaders
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  return headers;
}

export function handleUnauthorized(message = 'Your account has been deactivated or removed by the clinic administrator.') {
  const hadToken = !!localStorage.getItem('token');
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('clinic');
  clearStorageByPrefix('patient_treatment_notes_');

  if (hadToken && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('pivodent:unauthorized', {
        detail: { message }
      })
    );
  }
}

export async function apiFetch(url, options = {}) {
  const mergedHeaders = {
    ...getHeaders(),
    ...(options.headers || {})
  };

  const response = await fetch(url, {
    ...options,
    headers: mergedHeaders
  });

  if (response.status === 401) {
    let msg = 'Your account has been deactivated or removed by the clinic administrator.';
    try {
      const cloned = response.clone();
      const data = await cloned.json();
      if (data && data.message) {
        msg = data.message;
      }
    } catch {
      // Ignore JSON parsing errors on 401 response
    }
    handleUnauthorized(msg);
  }

  return response;
}

export class ApiError extends Error {
  constructor(message, { status = 0, fieldErrors = {}, data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.data = data;
  }
}

export function extractFieldErrors(errorsObj) {
  const fieldErrors = {};
  if (errorsObj && typeof errorsObj === 'object' && !Array.isArray(errorsObj)) {
    for (const [field, messages] of Object.entries(errorsObj)) {
      if (Array.isArray(messages) && messages.length > 0) {
        fieldErrors[field] = String(messages[0]);
      } else if (typeof messages === 'string' && messages.trim()) {
        fieldErrors[field] = messages.trim();
      }
    }
  }
  return fieldErrors;
}

const INTERNAL_ERROR_PATTERN = /(SQLSTATE\[|PDOException|Illuminate\\|Stack trace:|C:\\|\/var\/www\/|select\s+.*\s+from\s+|insert\s+into\s+|update\s+.*\s+set\s+)/i;

export async function parseApiResponse(res, fallbackMessage = 'Request failed.') {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fieldErrors = extractFieldErrors(data?.errors);
    const firstFieldError = Object.values(fieldErrors)[0];
    const rawMessage =
      (data && typeof data === 'object' && (data.message || data.error)) ||
      firstFieldError ||
      fallbackMessage;
    const isSafeServiceUnavailableMessage =
      res.status === 503 &&
      Boolean(data && typeof data === 'object' && data.message) &&
      !INTERNAL_ERROR_PATTERN.test(String(rawMessage || ''));
    const message =
      ((res.status >= 500 && !isSafeServiceUnavailableMessage) || INTERNAL_ERROR_PATTERN.test(String(rawMessage || '')))
        ? fallbackMessage
        : String(rawMessage);
    throw new ApiError(message, {
      status: res.status,
      fieldErrors,
      data,
    });
  }
  return data;
}
