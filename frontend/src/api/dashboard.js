import { BASE_URL, getHeaders, apiFetch, parseApiResponse } from './client';

export async function getOverview({ signal } = {}) {
  const res = await apiFetch(`${BASE_URL}/overview`, {
    headers: getHeaders(),
    signal,
  });
  return parseApiResponse(res, 'Failed to fetch overview data.');
}

export async function getAnalytics(range = '6months', { startDate, endDate, signal } = {}) {
  const params = new URLSearchParams({ range });
  if (startDate && endDate) {
    params.set('start_date', startDate);
    params.set('end_date', endDate);
  }
  const res = await apiFetch(`${BASE_URL}/analytics?${params.toString()}`, {
    headers: getHeaders(),
    signal,
  });
  return parseApiResponse(res, 'Failed to fetch analytics data.');
}

export async function getAppointments({ signal } = {}) {
  const res = await apiFetch(`${BASE_URL}/appointments`, {
    headers: getHeaders(),
    signal,
  });
  return parseApiResponse(res, 'Failed to fetch appointments.');
}

export async function createAppointment(data) {
  const res = await apiFetch(`${BASE_URL}/appointments`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Failed to create appointment.');
}

export async function updateAppointmentStatus(id, status, cancellationReason = null, extraPayload = {}) {
  const payload = { status, ...extraPayload };
  if (cancellationReason) {
    payload.cancellation_reason = cancellationReason;
  }
  const res = await apiFetch(`${BASE_URL}/appointments/${id}/status`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(payload)
  });
  return parseApiResponse(res, 'Failed to update status.');
}

export async function getSettings() {
  const res = await apiFetch(`${BASE_URL}/settings`, {
    headers: getHeaders()
  });
  return parseApiResponse(res, 'Failed to fetch settings.');
}

export async function updateSettings(data) {
  const res = await apiFetch(`${BASE_URL}/settings`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Failed to update settings.');
}

export async function getServices({ includeInactive = false, signal } = {}) {
  const query = includeInactive ? '?include_inactive=1' : '';
  const res = await apiFetch(`${BASE_URL}/services${query}`, {
    headers: getHeaders(),
    signal,
  });
  return parseApiResponse(res, 'Failed to fetch services.');
}

export async function addService(serviceName, price, extra = {}) {
  const res = await apiFetch(`${BASE_URL}/services`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ service_name: serviceName, price, ...extra })
  });
  return parseApiResponse(res, 'Failed to add service.');
}

export async function updateService(id, serviceName, price, extra = {}) {
  const res = await apiFetch(`${BASE_URL}/services/${id}`, {
    method: 'PUT',
    headers: getHeaders(),
    body: JSON.stringify({ service_name: serviceName, price, ...extra })
  });
  return parseApiResponse(res, 'Failed to update service.');
}

export async function deleteService(id) {
  const res = await apiFetch(`${BASE_URL}/services/${id}`, {
    method: 'DELETE',
    headers: getHeaders()
  });
  return parseApiResponse(res, 'Failed to delete service.');
}

export async function testEmailWorkflow(email, subject, body) {
  const res = await apiFetch(`${BASE_URL}/settings/test-email`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email, subject, body })
  });
  return parseApiResponse(res, 'Failed to dispatch test Email workflow.');
}

export async function getStaff() {
  const res = await apiFetch(`${BASE_URL}/staff`, {
    headers: getHeaders()
  });
  return parseApiResponse(res, 'Failed to fetch staff directory.');
}

export async function createStaff(data) {
  const res = await apiFetch(`${BASE_URL}/staff`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Failed to create staff member.');
}

export async function updateStaff(id, data) {
  const res = await apiFetch(`${BASE_URL}/staff/${id}`, {
    method: 'PUT',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Failed to update staff member.');
}

export async function deleteStaff(id) {
  const res = await apiFetch(`${BASE_URL}/staff/${id}`, {
    method: 'DELETE',
    headers: getHeaders()
  });
  return parseApiResponse(res, 'Failed to delete staff member.');
}

export async function getNotifications({ signal, history = false } = {}) {
  const query = history ? '?history=1' : '';
  const res = await apiFetch(`${BASE_URL}/notifications${query}`, {
    headers: getHeaders(),
    signal,
  });
  return parseApiResponse(res, 'Failed to fetch notifications.');
}

export async function markNotificationRead(id) {
  const res = await apiFetch(`${BASE_URL}/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
    headers: getHeaders()
  });
  return parseApiResponse(res, 'Failed to mark notification as read.');
}

export async function markAllNotificationsRead() {
  const res = await apiFetch(`${BASE_URL}/notifications/read-all`, {
    method: 'POST',
    headers: getHeaders()
  });
  return parseApiResponse(res, 'Failed to mark all notifications as read.');
}

export async function clearNotifications() {
  const res = await apiFetch(`${BASE_URL}/notifications`, {
    method: 'DELETE',
    headers: getHeaders()
  });
  return parseApiResponse(res, 'Failed to clear notifications.');
}

export async function getSubscription() {
  const res = await apiFetch(`${BASE_URL}/subscription`, {
    headers: getHeaders()
  });
  return parseApiResponse(res, 'Failed to fetch subscription data.');
}

export async function changeSubscriptionPlan(plan_code) {
  const res = await apiFetch(`${BASE_URL}/subscription/change-plan`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ plan_code })
  });
  return parseApiResponse(res, 'Failed to update subscription plan.');
}

export async function getInboxConversations({ signal } = {}) {
  const res = await apiFetch(`${BASE_URL}/inbox`, {
    headers: getHeaders(),
    signal,
  });
  return parseApiResponse(res, 'Failed to fetch inbox conversations.');
}

export async function sendInboxReply(conversation_id, message) {
  const res = await apiFetch(`${BASE_URL}/inbox/reply`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ conversation_id, message })
  });
  return parseApiResponse(res, 'Failed to send reply.');
}

export async function updateInboxConversationStatus(payload) {
  const res = await apiFetch(`${BASE_URL}/inbox/status`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(payload)
  });
  return parseApiResponse(res, 'Failed to update conversation status.');
}

export async function getPlatformAnnouncements() {
  const res = await apiFetch(`${BASE_URL}/announcements`, {
    headers: getHeaders(),
  });
  return parseApiResponse(res, 'Failed to load platform announcements.');
}

export async function testEmailChatbot(payload) {
  const res = await apiFetch(`${BASE_URL}/settings/test-email-chatbot`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(payload),
  });
  return parseApiResponse(res, 'Failed to test email auto-responder.');
}
