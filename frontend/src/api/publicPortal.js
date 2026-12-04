import { API_ROOT, parseApiResponse } from './client';

const PUBLIC_BASE_URL = `${API_ROOT}/public/clinics`;

const defaultHeaders = {
  'Accept': 'application/json',
  'ngrok-skip-browser-warning': 'true',
};

export async function fetchPublicClinicInfo(slug) {
  const res = await fetch(`${PUBLIC_BASE_URL}/${slug}/info`, {
    headers: defaultHeaders
  });
  return parseApiResponse(res, 'Failed to fetch clinic information');
}

export async function fetchPublicClinicServices(slug) {
  const res = await fetch(`${PUBLIC_BASE_URL}/${slug}/services`, {
    headers: defaultHeaders
  });
  return parseApiResponse(res, 'Failed to fetch services');
}

export async function fetchPublicClinicSlots(slug, params = {}) {
  const query = new URLSearchParams(params).toString();
  const url = `${PUBLIC_BASE_URL}/${slug}/slots${query ? `?${query}` : ''}`;
  const res = await fetch(url, {
    headers: defaultHeaders
  });
  return parseApiResponse(res, 'Failed to fetch available time slots');
}

export async function submitPublicBooking(slug, payload) {
  const res = await fetch(`${PUBLIC_BASE_URL}/${slug}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...defaultHeaders,
    },
    body: JSON.stringify(payload)
  });
  return parseApiResponse(res, 'Failed to submit appointment booking');
}

export async function lookupPublicAppointment(slug, query) {
  const res = await fetch(`${PUBLIC_BASE_URL}/${slug}/appointments/lookup?query=${encodeURIComponent(query)}`, {
    headers: defaultHeaders
  });
  return parseApiResponse(res, 'Failed to lookup appointment');
}

export async function cancelPublicAppointment(slug, { reference_number, contact_number, reason }) {
  const res = await fetch(`${PUBLIC_BASE_URL}/${slug}/appointments/cancel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...defaultHeaders,
    },
    body: JSON.stringify({ reference_number, contact_number, reason })
  });
  return parseApiResponse(res, 'Failed to cancel appointment');
}

export async function endMessengerConversation(slug, senderId) {
  const res = await fetch(`${PUBLIC_BASE_URL}/${slug}/end-conversation`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...defaultHeaders,
    },
    body: JSON.stringify({ sender_id: senderId })
  });
  return res.json().catch(() => ({ success: true }));
}
