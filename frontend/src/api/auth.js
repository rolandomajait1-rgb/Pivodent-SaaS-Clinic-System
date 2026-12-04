import { BASE_URL, getHeaders, apiFetch, parseApiResponse } from './client';

export async function getMe({ signal } = {}) {
  const res = await apiFetch(`${BASE_URL}/auth/me`, { signal });
  return parseApiResponse(res, 'Session expired or user removed.');
}

export async function updateProfile(data) {
  const res = await apiFetch(`${BASE_URL}/auth/profile`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return parseApiResponse(res, 'Failed to update profile.');
}

export async function changePassword(data) {
  const res = await apiFetch(`${BASE_URL}/auth/password`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return parseApiResponse(res, 'Failed to update password.');
}

export async function login(email, password) {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email, password })
  });
  return parseApiResponse(res, 'Login failed.');
}

export async function googleLogin(credential) {
  const res = await fetch(`${BASE_URL}/auth/google-login`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ credential })
  });
  return parseApiResponse(res, 'Google login failed.');
}

export async function logout() {
  const res = await fetch(`${BASE_URL}/auth/logout`, {
    method: 'POST',
    headers: getHeaders()
  });
  return parseApiResponse(res, 'Failed to logout.');
}

export async function register(data) {
  const res = await fetch(`${BASE_URL}/auth/register`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Registration failed.');
}

export async function verifyEmail(token) {
  const res = await fetch(`${BASE_URL}/auth/verify-email`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ token })
  });
  return parseApiResponse(res, 'Email verification failed.');
}

export async function resendVerification(email) {
  const res = await fetch(`${BASE_URL}/auth/resend-verification`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email })
  });
  return parseApiResponse(res, 'Failed to resend verification email.');
}

export async function forgotPassword(email) {
  const res = await fetch(`${BASE_URL}/auth/forgot-password`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email })
  });
  return parseApiResponse(res, 'Failed to request password reset link.');
}

export async function resetPassword(data) {
  const res = await fetch(`${BASE_URL}/auth/reset-password`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Failed to reset password.');
}

export async function acceptInvite(data) {
  const res = await fetch(`${BASE_URL}/auth/accept-invite`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Failed to accept invitation.');
}

export async function checkInviteToken(token) {
  const res = await fetch(`${BASE_URL}/auth/check-invite?token=${encodeURIComponent(token)}`, {
    method: 'GET',
    headers: getHeaders(),
  });
  if (!res.ok) {
    return { valid: false };
  }
  return res.json().catch(() => ({ valid: false }));
}
