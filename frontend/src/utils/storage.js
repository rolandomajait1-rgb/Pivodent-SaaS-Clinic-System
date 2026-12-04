const MAX_DATA_URI_LENGTH = 16 * 1024;

/**
 * Safely parse a JSON string, returning fallback if parsing fails or input is empty.
 */
export function safeJsonParse(value, fallback = null) {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  if (typeof value !== 'string') {
    return value;
  }
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

/**
 * Strip oversized base64 data: URIs (> 16KB) recursively from an object before
 * persisting to localStorage to prevent QuotaExceededError crashes.
 */
export function stripLargeDataUris(value, maxLength = MAX_DATA_URI_LENGTH) {
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    if (value.startsWith('data:') && value.length > maxLength) {
      return null;
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => stripLargeDataUris(item, maxLength));
  }

  if (typeof value === 'object') {
    const cleaned = {};
    for (const [key, val] of Object.entries(value)) {
      cleaned[key] = stripLargeDataUris(val, maxLength);
    }
    return cleaned;
  }

  return value;
}

/**
 * Safely read and JSON-parse a key from localStorage.
 */
export function safeStorageGet(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return safeJsonParse(raw, fallback);
  } catch {
    return fallback;
  }
}

/**
 * Safely serialize and store a value in localStorage, stripping large data URIs
 * and catching QuotaExceededError or SecurityError without crashing the app.
 */
export function safeStorageSet(key, value) {
  try {
    if (value === undefined) {
      localStorage.removeItem(key);
      return true;
    }
    const serialized =
      typeof value === 'string'
        ? value
        : JSON.stringify(stripLargeDataUris(value));
    localStorage.setItem(key, serialized);
    return true;
  } catch (err) {
    console.warn(`Failed to persist "${key}" to localStorage:`, err?.message || err);
    return false;
  }
}

/**
 * Remove all localStorage keys matching a given prefix (e.g. PHI notes on logout).
 */
export function clearStorageByPrefix(prefix) {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
}
