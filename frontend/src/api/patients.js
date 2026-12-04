import { BASE_URL, getHeaders, apiFetch, parseApiResponse } from './client';

export async function getPatients({ signal } = {}) {
  const res = await apiFetch(`${BASE_URL}/patients`, {
    headers: getHeaders(),
    signal,
  });
  return parseApiResponse(res, 'Failed to fetch patients.');
}

export async function getPatientEhr(patientId, { signal } = {}) {
  const res = await apiFetch(`${BASE_URL}/patients/${patientId}/ehr`, {
    headers: getHeaders(),
    signal,
  });
  return parseApiResponse(res, 'Failed to fetch patient EHR data.');
}

export async function createPatient(data) {
  const res = await apiFetch(`${BASE_URL}/patients`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Failed to create patient.');
}

export async function updatePatient(patientId, data) {
  const res = await apiFetch(`${BASE_URL}/patients/${patientId}`, {
    method: 'PUT',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Failed to update patient.');
}

export async function createPrescription(patientId, data) {
  const res = await apiFetch(`${BASE_URL}/patients/${patientId}/prescriptions`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Failed to create prescription.');
}

export async function createSoapNote(patientId, data) {
  const res = await apiFetch(`${BASE_URL}/patients/${patientId}/soap-notes`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  });
  return parseApiResponse(res, 'Failed to record SOAP note.');
}
