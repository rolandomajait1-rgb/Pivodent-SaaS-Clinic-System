import { z } from 'zod';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-()\s]{7,25}$/;
const URL_REGEX = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

export function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const optionalTrimmedString = (maxLen, label = 'Field') =>
  z
    .string()
    .optional()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length <= maxLen, `${label} must be at most ${maxLen} characters.`);

const optionalEmailSchema = z
  .string()
  .optional()
  .transform((v) => (v ?? '').trim())
  .refine((v) => v.length <= 255, 'Email must be at most 255 characters.')
  .refine((v) => !v || EMAIL_REGEX.test(v), 'Please enter a valid email address.');

const requiredEmailSchema = z
  .string()
  .transform((v) => (v ?? '').trim())
  .refine((v) => v.length > 0, 'Email address is required.')
  .refine((v) => v.length <= 255, 'Email must be at most 255 characters.')
  .refine((v) => EMAIL_REGEX.test(v), 'Please enter a valid email address.');

const optionalPhoneSchema = z
  .string()
  .optional()
  .transform((v) => (v ?? '').trim())
  .refine((v) => !v || PHONE_REGEX.test(v), 'Please enter a valid phone number (7–25 characters).');

const requiredPhoneSchema = z
  .string()
  .transform((v) => (v ?? '').trim())
  .refine((v) => v.length > 0, 'Contact number is required.')
  .refine((v) => PHONE_REGEX.test(v), 'Please enter a valid phone number (7–25 characters).');

const optionalUrlSchema = z
  .string()
  .optional()
  .transform((v) => (v ?? '').trim())
  .refine((v) => v.length <= 255, 'URL must be at most 255 characters.')
  .refine((v) => !v || URL_REGEX.test(v), 'Please enter a valid URL starting with http:// or https://.');

const optionalPastDateSchema = z
  .string()
  .optional()
  .transform((v) => (v ?? '').trim())
  .refine(
    (v) => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v <= getTodayDateStr()),
    'Birth date cannot be in the future.'
  );

export const loginSchema = z.object({
  email: requiredEmailSchema,
  password: z
    .string()
    .refine((v) => v.length > 0, 'Password is required.')
    .refine((v) => v.length <= 255, 'Password is too long.'),
});

export const registerSchema = z.object({
  clinic_name: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Clinic name must be at least 2 characters.')
    .refine((v) => v.length <= 150, 'Clinic name must be at most 150 characters.'),
  name: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Full name must be at least 2 characters.')
    .refine((v) => v.length <= 150, 'Full name must be at most 150 characters.'),
  email: requiredEmailSchema,
  password: z
    .string()
    .refine((v) => v.length >= 8, 'Password must be at least 8 characters.')
    .refine((v) => v.length <= 128, 'Password must be at most 128 characters.'),
  phone: optionalPhoneSchema,
});

export const profileSchema = z.object({
  name: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Full name must be at least 2 characters.')
    .refine((v) => v.length <= 150, 'Full name must be at most 150 characters.'),
  email: requiredEmailSchema,
  phone: optionalPhoneSchema,
  website: optionalUrlSchema,
  address: optionalTrimmedString(255, 'Address'),
  license_number: optionalTrimmedString(100, 'License number'),
  specialization: optionalTrimmedString(100, 'Specialization'),
  bio: optionalTrimmedString(1000, 'Bio'),
});

export const appointmentSchema = z.object({
  patient_name: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Patient name is required.')
    .refine((v) => v.length <= 150, 'Patient name must be at most 150 characters.'),
  phone: requiredPhoneSchema,
  service_id: z
    .union([z.string(), z.number()])
    .transform((v) => String(v ?? '').trim())
    .refine((v) => v.length > 0, 'Please select a service.'),
  date: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), 'Please select a valid appointment date.'),
  time: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length > 0, 'Please select a time slot.'),
  birthday: optionalPastDateSchema,
  age: z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => (v === '' || v === null || v === undefined ? '' : String(v).trim()))
    .refine((v) => {
      if (!v) return true;
      const n = Number(v);
      return Number.isInteger(n) && n >= 0 && n <= 120;
    }, 'Age must be a whole number between 0 and 120.'),
  medical_notes: optionalTrimmedString(2000, 'Notes'),
});

export const publicBookingStep1Schema = z.object({
  patientName: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Full name is required (at least 2 characters).')
    .refine((v) => v.length <= 150, 'Full name must be at most 150 characters.'),
  email: optionalEmailSchema,
  contactNumber: requiredPhoneSchema,
  birthDate: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length > 0, 'Birth date is required.')
    .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v <= getTodayDateStr(), 'Birth date cannot be in the future.'),
  address: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 3, 'Address is required.')
    .refine((v) => v.length <= 255, 'Address must be at most 255 characters.'),
  reason: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Reason for visit is required.')
    .refine((v) => v.length <= 500, 'Reason for visit must be at most 500 characters.'),
  emergencyName: optionalTrimmedString(150, 'Emergency contact name'),
  emergencyPhone: optionalPhoneSchema,
});

export const clinicSettingsSchema = z.object({
  clinic_name: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Clinic name is required (at least 2 characters).')
    .refine((v) => v.length <= 150, 'Clinic name must be at most 150 characters.'),
  clinic_phone: optionalPhoneSchema,
  clinic_address: optionalTrimmedString(255, 'Clinic address'),
  email_reply_to: optionalEmailSchema,
  smtp_host: optionalTrimmedString(255, 'SMTP host'),
  smtp_port: z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => (v === '' || v === null || v === undefined ? '' : String(v).trim()))
    .refine((v) => {
      if (!v) return true;
      const n = Number(v);
      return Number.isInteger(n) && n >= 1 && n <= 65535;
    }, 'SMTP port must be between 1 and 65535.'),
  smtp_username: optionalTrimmedString(255, 'SMTP username'),
  smtp_from_address: optionalEmailSchema,
  smtp_from_name: optionalTrimmedString(150, 'Sender name'),
});

export const serviceSchema = z.object({
  service_name: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Service name is required (at least 2 characters).')
    .refine((v) => v.length <= 150, 'Service name must be at most 150 characters.'),
  price: z
    .union([z.string(), z.number()])
    .transform((v) => (v === '' || v === null || v === undefined ? NaN : Number(v)))
    .refine((v) => Number.isFinite(v) && v >= 0, 'Price must be a number of 0 or greater.')
    .refine((v) => v <= 10000000, 'Price exceeds maximum allowed value.'),
  duration_minutes: z
    .union([z.string(), z.number()])
    .transform((v) => (v === '' || v === null || v === undefined ? 30 : Number(v)))
    .refine(
      (v) => Number.isInteger(v) && v >= 5 && v <= 480,
      'Duration must be a whole number between 5 and 480 minutes.'
    ),
});

export const patientSchema = z.object({
  full_name: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Patient full name is required (at least 2 characters).')
    .refine((v) => v.length <= 150, 'Full name must be at most 150 characters.'),
  contact_number: requiredPhoneSchema,
  email: optionalEmailSchema,
  birth_date: optionalPastDateSchema,
  age: z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => (v === '' || v === null || v === undefined ? '' : String(v).trim()))
    .refine((v) => {
      if (!v) return true;
      const n = Number(v);
      return Number.isInteger(n) && n >= 0 && n <= 120;
    }, 'Age must be a whole number between 0 and 120.'),
  gender: optionalTrimmedString(50, 'Gender'),
  address: optionalTrimmedString(255, 'Address'),
  medical_history: optionalTrimmedString(5000, 'Medical history'),
  notes: optionalTrimmedString(5000, 'Notes'),
});

export const soapNoteSchema = z.object({
  subjective: optionalTrimmedString(5000, 'Subjective'),
  objective: optionalTrimmedString(5000, 'Objective'),
  assessment: optionalTrimmedString(5000, 'Assessment'),
  plan: optionalTrimmedString(5000, 'Plan'),
  tooth_number: optionalTrimmedString(50, 'Tooth number'),
  blood_pressure: optionalTrimmedString(30, 'Blood pressure'),
  heart_rate: z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => (v === '' || v === null || v === undefined ? '' : String(v).trim()))
    .refine((v) => {
      if (!v) return true;
      const n = Number(v);
      return Number.isFinite(n) && n >= 20 && n <= 250;
    }, 'Heart rate must be between 20 and 250 bpm.'),
  temperature: z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => (v === '' || v === null || v === undefined ? '' : String(v).trim()))
    .refine((v) => {
      if (!v) return true;
      const n = Number(v);
      return Number.isFinite(n) && n >= 30 && n <= 45;
    }, 'Temperature must be between 30°C and 45°C.'),
}).refine(
  (d) => Boolean(d.subjective || d.objective || d.assessment || d.plan),
  { message: 'Please fill in at least one SOAP field (Subjective, Objective, Assessment, or Plan).', path: ['subjective'] }
);

export const prescriptionSchema = z.object({
  diagnosis: optionalTrimmedString(500, 'Diagnosis'),
  notes: optionalTrimmedString(2000, 'Notes'),
  items: z
    .array(
      z.object({
        medication_name: z
          .string()
          .transform((v) => (v ?? '').trim())
          .refine((v) => v.length > 0, 'Medication name is required.')
          .refine((v) => v.length <= 150, 'Medication name is too long.'),
        dosage: z
          .string()
          .transform((v) => (v ?? '').trim())
          .refine((v) => v.length > 0, 'Dosage is required.')
          .refine((v) => v.length <= 100, 'Dosage is too long.'),
        frequency: z
          .string()
          .transform((v) => (v ?? '').trim())
          .refine((v) => v.length > 0, 'Frequency is required.')
          .refine((v) => v.length <= 100, 'Frequency is too long.'),
        quantity: z
          .union([z.string(), z.number()])
          .transform((v) => String(v ?? '').trim())
          .refine((v) => v.length > 0, 'Quantity is required.')
          .refine((v) => v.length <= 50, 'Quantity is too long.'),
        instructions: optionalTrimmedString(500, 'Instructions'),
      })
    )
    .min(1, 'At least one medication is required.'),
});

export const staffSchema = z.object({
  name: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Full name is required (at least 2 characters).')
    .refine((v) => v.length <= 150, 'Full name must be at most 150 characters.'),
  email: requiredEmailSchema,
  role: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length > 0, 'Role is required.'),
  phone: optionalPhoneSchema,
  password: z
    .string()
    .optional()
    .transform((v) => v ?? '')
    .refine((v) => !v || v.length >= 8, 'Password must be at least 8 characters.')
    .refine((v) => v.length <= 128, 'Password must be at most 128 characters.'),
});

export const planSchema = z.object({
  name: z
    .string()
    .transform((v) => (v ?? '').trim())
    .refine((v) => v.length >= 2, 'Plan name is required (at least 2 characters).')
    .refine((v) => v.length <= 100, 'Plan name must be at most 100 characters.'),
  code: z
    .string()
    .transform((v) => (v ?? '').trim().toLowerCase())
    .refine((v) => /^[a-z0-9_-]{2,50}$/.test(v), 'Plan code must be 2–50 lowercase letters, numbers, hyphens, or underscores.'),
  price: z
    .union([z.string(), z.number()])
    .transform((v) => (v === '' || v === null || v === undefined ? NaN : Number(v)))
    .refine((v) => Number.isFinite(v) && v >= 0, 'Price must be 0 or greater.'),
  features: z
    .array(z.string().transform((v) => v.trim()).refine((v) => v.length > 0))
    .min(1, 'Please add at least one feature.'),
});

export function validateWithSchema(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data, errors: {} };
  }
  const errors = {};
  for (const issue of result.error.issues || []) {
    const key = issue.path && issue.path.length > 0 ? issue.path.join('.') : '_form';
    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }
  return { success: false, data: null, errors };
}

export function validateImageFile(
  file,
  {
    maxSizeBytes = 2 * 1024 * 1024,
    allowedTypes = ['image/png', 'image/jpeg', 'image/webp'],
  } = {}
) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }
  if (!allowedTypes.includes(file.type)) {
    const readable = allowedTypes.map((t) => t.replace('image/', '').toUpperCase()).join(', ');
    return { valid: false, error: `Unsupported file type. Allowed formats: ${readable}.` };
  }
  if (file.size > maxSizeBytes) {
    const maxMb = (maxSizeBytes / (1024 * 1024)).toFixed(maxSizeBytes % (1024 * 1024) === 0 ? 0 : 1);
    return { valid: false, error: `File size exceeds the ${maxMb}MB limit.` };
  }
  return { valid: true, error: null };
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
