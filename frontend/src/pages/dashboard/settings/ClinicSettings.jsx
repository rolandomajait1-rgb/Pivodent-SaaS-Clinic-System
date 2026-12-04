import { useState, useEffect, useCallback, useRef } from 'react';
import { getSettings, updateSettings, getServices, addService, deleteService, updateService } from '../../../api';
import { FacebookIntegration, EmailIntegration } from './components';
import { useNotifications } from '../../../context/NotificationContext';
import {
  CheckCircle,
  Plus,
  Trash,
  Check,
  X,
  Clock,
  ChatCircleText,
  Sparkle,
} from '@phosphor-icons/react';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import assets from '../../../assets';
import {
  clinicSettingsSchema,
  serviceSchema,
  validateWithSchema,
  validateImageFile,
} from '../../../validation/schemas';

function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return NaN;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return NaN;
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const period = match[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 60 + mins;
}

const SETTINGS_TABS = [
  { id: 'general', label: 'General Info', icon: assets.figmaSettingsGeneral, iconIsWhite: true },
  { id: 'commu', label: 'Communication Channels', icon: assets.figmaSettingsChannels },
  { id: 'schedule', label: 'Schedule & Booking', icon: assets.figmaSettingsSchedule },
  { id: 'cancel', label: 'Cancellation & No-show', icon: assets.figmaSettingsCancel },
  { id: 'services', label: 'Services & Pricing', icon: assets.figmaSettingsServices },
];

const ACTIVE_TAB_STYLE = {
  backgroundImage: 'linear-gradient(81.01323841378391deg, rgb(19, 95, 91) 0.2288%, rgb(0, 137, 130) 99.304%)',
  boxShadow: '0px 5px 6.5px rgba(25, 76, 72, 0.11)',
};

const SAVE_BUTTON_STYLE = {
  backgroundImage: 'linear-gradient(165.5594578936292deg, rgb(22, 133, 128) 0%, rgb(85, 198, 194) 100%)',
  boxShadow: '0px 6px 8px rgba(36, 140, 135, 0.18)',
};

const LATE_ARRIVAL_OPTIONS = [
  {
    value: 'move_to_end',
    title: 'Move to End of Queue',
    description: 'Patient keeps their appointment but goes to the back of the queue.',
  },
  {
    value: 'prompt_reschedule',
    title: 'Prompt Reschedule',
    description: 'Mark as no-show and send patient a rescheduling link.',
  },
  {
    value: 'late_arrival_action',
    title: 'Late Arrival Action',
    description: 'Choose what happens when a patient arrives late.',
  },
];

const SERVICE_CATEGORIES = [
  'Preventive',
  'Diagnostic',
  'Restorative',
  'Endodontic',
  'Cosmetic',
  'Surgical',
  'Consultation',
  'Procedure',
  'Imaging',
  'Treatment',
  'Routine',
  'General Dentistry',
];

function FigmaToggle({ checked, onChange, ariaLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`w-[60px] px-[4px] py-[3px] rounded-full flex items-center transition-colors cursor-pointer shrink-0 ${
        checked ? 'bg-[#1a8a7a] justify-end' : 'bg-[#cecece] justify-start'
      }`}
    >
      <div
        className="size-[18px] bg-white rounded-full"
        style={{ boxShadow: '0px 1px 3px 0px rgba(0, 0, 0, 0.1), 0px 1px 2px 0px rgba(0, 0, 0, 0.1)' }}
      />
    </button>
  );
}

function NumberStepper({ value, onChange, min = 0, max = 999, unit, ariaLabel }) {
  return (
    <div className="flex items-center gap-[5px] self-end sm:self-auto shrink-0">
      <div className="w-[150px] sm:w-[200px] h-[34.667px] border-[1.333px] border-[#e5e7eb] rounded-[5px] px-[13.333px] bg-white flex items-center justify-between gap-[10px]">
        <input
          type="number"
          min={min}
          max={max}
          aria-label={ariaLabel}
          value={value}
          onChange={(e) => {
            const parsed = parseInt(e.target.value, 10);
            const next = Number.isNaN(parsed) ? min : Math.min(max, Math.max(min, parsed));
            onChange(next);
          }}
          className="w-full bg-transparent text-[#102f2e] text-[14px] font-normal leading-[20px] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        />
        <div className="flex flex-col items-center justify-center gap-[2px] shrink-0">
          <button
            type="button"
            onClick={() => onChange(Math.min(max, value + 1))}
            aria-label={`Increase ${ariaLabel || 'value'}`}
            className="cursor-pointer p-0.5 opacity-80 hover:opacity-100"
          >
            <img
              src={assets.figmaSettingsChevronUp}
              alt=""
              width={7.5}
              height={3.75}
              className="-scale-y-100 block"
            />
          </button>
          <button
            type="button"
            onClick={() => onChange(Math.max(min, value - 1))}
            aria-label={`Decrease ${ariaLabel || 'value'}`}
            className="cursor-pointer p-0.5 opacity-80 hover:opacity-100"
          >
            <img
              src={assets.figmaSettingsChevronDown}
              alt=""
              width={7.5}
              height={3.75}
              className="block"
            />
          </button>
        </div>
      </div>

      <div className="bg-white border-[1.33px] border-[#e5e7eb] rounded-[5px] w-[100px] sm:w-[115px] h-[34.667px] flex items-center justify-center px-2">
        <span className="text-[#7d9290] text-[14px] font-medium leading-[20px] text-center whitespace-nowrap">
          {unit}
        </span>
      </div>
    </div>
  );
}

const DAYS_OF_WEEK = [
  { id: 'monday', label: 'Monday' },
  { id: 'tuesday', label: 'Tuesday' },
  { id: 'wednesday', label: 'Wednesday' },
  { id: 'thursday', label: 'Thursday' },
  { id: 'friday', label: 'Friday' },
  { id: 'saturday', label: 'Saturday' },
  { id: 'sunday', label: 'Sunday' },
];

const DEFAULT_OPERATING_HOURS = {
  monday: { enabled: true, open: '08:00 AM', close: '05:00 PM' },
  tuesday: { enabled: true, open: '08:00 AM', close: '05:00 PM' },
  wednesday: { enabled: true, open: '08:00 AM', close: '05:00 PM' },
  thursday: { enabled: true, open: '08:00 AM', close: '05:00 PM' },
  friday: { enabled: true, open: '08:00 AM', close: '05:00 PM' },
  saturday: { enabled: true, open: '08:00 AM', close: '05:00 PM' },
  sunday: { enabled: false, open: '08:00 AM', close: '05:00 PM' },
};

const TIME_OPTIONS = [
  '06:00 AM', '06:30 AM', '07:00 AM', '07:30 AM', '08:00 AM', '08:30 AM',
  '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM',
  '12:00 PM', '12:30 PM', '01:00 PM', '01:30 PM', '02:00 PM', '02:30 PM',
  '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM', '05:00 PM', '05:30 PM',
  '06:00 PM', '06:30 PM', '07:00 PM', '07:30 PM', '08:00 PM', '08:30 PM',
  '09:00 PM', '10:00 PM'
];

export default function ClinicSettings({ onClinicUpdate, onLaunchWizard, onSubTabChange }) {
  const { showToast } = useNotifications();
  const fileInputRef = useRef(null);

  // Active Sub-Tab: general, commu, schedule, cancel, services
  // If returning from Facebook OAuth (has code & state in URL), open 'commu', otherwise default to 'general'
  const [activeSubTab, setActiveSubTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('code') && params.has('state')) {
      return 'commu';
    }
    return 'general';
  });

  const handleSubTabChange = (tabId) => {
    setActiveSubTab(tabId);
    onSubTabChange?.(tabId);
  };

  // Base Clinic States (Tab 1: General Info)
  const [clinicName, setClinicName] = useState('PIVODENT');
  const [clinicTagline, setClinicTagline] = useState('Dental Clinic');
  const [clinicPhone, setClinicPhone] = useState('+63 92 8123 4567');
  const [clinicEmail, setClinicEmail] = useState('info@pivodent.com');
  const [clinicWebsite, setClinicWebsite] = useState('www.pivodent.com');
  const [clinicAddress, setClinicAddress] = useState('123 Dental Avenue, Makati City, Metro Manila');
  const [clinicLogo, setClinicLogo] = useState('');
  const [clinicData, setClinicData] = useState(null);
  const [operatingHoursText, setOperatingHoursText] = useState('Mon - Sat: 9:00 AM - 6:00 PM');

  // Tab 2: Communication Channels
  const [messengerEnabled, setMessengerEnabled] = useState(true);
  const [messengerHandle, setMessengerHandle] = useState('');

  const [emailEnabled, setEmailEnabled] = useState(true);
  const [emailFromName, setEmailFromName] = useState('pivodent');
  const [emailFromAddress, setEmailFromAddress] = useState('');
  const [emailReplyTo, setEmailReplyTo] = useState('');
  const [emailFooter, setEmailFooter] = useState('');
  const [emailConfirmationEnabled, setEmailConfirmationEnabled] = useState(true);
  const [emailReminderEnabled, setEmailReminderEnabled] = useState(true);
  const [emailAutoReplyEnabled, setEmailAutoReplyEnabled] = useState(true);
  const [emailPostVisitEnabled, setEmailPostVisitEnabled] = useState(false);
  const [smtpEnabled, setSmtpEnabled] = useState(false);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUsername, setSmtpUsername] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [hasSmtpPassword, setHasSmtpPassword] = useState(false);
  const [smtpEncryption, setSmtpEncryption] = useState('tls');
  const [smtpFromAddress, setSmtpFromAddress] = useState('');
  const [emailSubjectApproved, setEmailSubjectApproved] = useState('');
  const [emailBodyApproved, setEmailBodyApproved] = useState('');
  const [emailSubjectCancelled, setEmailSubjectCancelled] = useState('');
  const [emailBodyCancelled, setEmailBodyCancelled] = useState('');

  // Tab 3: Schedule & Booking Rules
  const [bufferTime, setBufferTime] = useState('30 minutes');
  const [dailyCap, setDailyCap] = useState(1);
  const [advanceLimit, setAdvanceLimit] = useState('4 weeks');
  const [allowSameDay, setAllowSameDay] = useState(true);
  const [autoConfirm, setAutoConfirm] = useState(true);
  const [availableRooms, setAvailableRooms] = useState(2);
  const [operatingHours, setOperatingHours] = useState(DEFAULT_OPERATING_HOURS);
  const [bookingPolicyNotice, setBookingPolicyNotice] = useState('');

  // Tab 4: Cancellation & No-Show
  const [cancellationLockWindow, setCancellationLockWindow] = useState(1);
  const [noShowGracePeriod, setNoShowGracePeriod] = useState(1);
  const [autoFlagNoShow, setAutoFlagNoShow] = useState(true);
  const [repeatNoShowThreshold, setRepeatNoShowThreshold] = useState(1);
  const [lateArrivalBehavior, setLateArrivalBehavior] = useState('late_arrival_action');

  // Tab 5: Services & Pricing
  const [services, setServices] = useState([]);
  const [initialServices, setInitialServices] = useState([]);
  const [newServiceName, setNewServiceName] = useState('');
  const [newServiceCategory, setNewServiceCategory] = useState('Preventive');
  const [newServiceDuration, setNewServiceDuration] = useState('30');
  const [newServicePrice, setNewServicePrice] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState(null);
  const [editingServiceName, setEditingServiceName] = useState('');
  const [editingServiceCategory, setEditingServiceCategory] = useState('Preventive');
  const [editingServiceDuration, setEditingServiceDuration] = useState('30');
  const [editingServicePrice, setEditingServicePrice] = useState('');
  const [deletingServiceId, setDeletingServiceId] = useState(null);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All');
  const [showCategoryMenu, setShowCategoryMenu] = useState(false);

  // General Status
  const [isLoading, setIsLoading] = useState(true);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedPortalLink, setCopiedPortalLink] = useState(false);
  const [settingsErrors, setSettingsErrors] = useState({});
  const [serviceError, setServiceError] = useState('');
  const [isAddingService, setIsAddingService] = useState(false);
  const [isUpdatingService, setIsUpdatingService] = useState(false);
  const timersRef = useRef([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => clearTimeout(id));
      timers.length = 0;
    };
  }, []);

  const fetchSettingsData = useCallback(async () => {
    try {
      const data = await getSettings();
      setClinicData(data);
      setClinicName(data.clinic_name || 'PIVODENT');
      setClinicPhone(data.contact_number || '+63 92 8123 4567');
      setClinicEmail(data.email || 'info@pivodent.com');
      setClinicAddress(data.address || '123 Dental Avenue, Makati City, Metro Manila');
      setClinicLogo(data.logo_url || '');

      const branding = data.branding_settings || {};
      setClinicTagline(branding.tagline || 'Dental Clinic');
      setClinicWebsite(branding.website || 'www.pivodent.com');
      setOperatingHoursText(branding.operating_hours_text || data.operating_hours_text || 'Mon - Sat: 9:00 AM - 6:00 PM');
      if (branding.logo_url && !data.logo_url) {
        setClinicLogo(branding.logo_url);
      }

      const notifSettings = data.notification_settings || {};

      // Channels
      const isFbActive = Boolean(data.fb_page_integration?.is_active && data.fb_page_integration?.fb_page_id);
      setMessengerEnabled(notifSettings.messenger_enabled ?? isFbActive);
      setMessengerHandle(isFbActive ? (data.fb_page_integration?.fb_page_name || '') : '');
      setEmailEnabled(notifSettings.email_enabled ?? false);

      // Email Settings
      setEmailFromName(notifSettings.email_from_name ?? data.clinic_name ?? 'PIVODENT');
      setEmailFromAddress(notifSettings.email_from_address ?? notifSettings.smtp_from_address ?? data.email ?? 'info@pivodent.com');
      setEmailReplyTo(notifSettings.email_reply_to ?? '');
      setEmailFooter(notifSettings.email_footer ?? data.address ?? '');
      setEmailConfirmationEnabled(notifSettings.email_confirmation_enabled ?? true);
      setEmailReminderEnabled(notifSettings.email_reminder_enabled ?? true);
      setEmailAutoReplyEnabled(notifSettings.email_auto_reply_enabled ?? true);
      setEmailPostVisitEnabled(notifSettings.email_post_visit_enabled ?? false);
      setEmailSubjectApproved(notifSettings.email_subject_approved ?? "Confirmed: Your Appointment at {clinic_name}");
      setEmailBodyApproved(notifSettings.email_body_approved ?? "<p>Dear {patient_name}, your appointment is confirmed for {date} at {time}.</p>");
      setEmailSubjectCancelled(notifSettings.email_subject_cancelled ?? "Cancelled: Your Appointment at {clinic_name}");
      setEmailBodyCancelled(notifSettings.email_body_cancelled ?? "<p>Dear {patient_name}, your appointment has been cancelled. {reason}</p>");

      // SMTP
      setSmtpEnabled(notifSettings.smtp_enabled ?? false);
      setSmtpHost(notifSettings.smtp_host ?? '');
      setSmtpPort(notifSettings.smtp_port ?? '587');
      setSmtpUsername(notifSettings.smtp_username ?? '');
      setSmtpPassword('');
      setHasSmtpPassword(Boolean(notifSettings.has_smtp_password || notifSettings.smtp_password));
      setSmtpEncryption(notifSettings.smtp_encryption ?? 'tls');
      setSmtpFromAddress(notifSettings.smtp_from_address ?? '');

      // Schedule & Booking Rules
      setBufferTime(notifSettings.buffer_time ?? '30 minutes');
      setDailyCap(Number(notifSettings.daily_appointment_cap ?? 1));
      setAdvanceLimit(notifSettings.advance_booking_limit ?? '4 weeks');
      setAllowSameDay(notifSettings.allow_same_day_booking ?? true);
      setAutoConfirm(notifSettings.auto_confirm_appointments ?? true);
      setAvailableRooms(Number(notifSettings.available_rooms ?? 2));
      setBookingPolicyNotice(notifSettings.booking_policy_notice ?? '');

      // Operating Hours
      if (data.operating_hours && typeof data.operating_hours === 'object') {
        setOperatingHours({ ...DEFAULT_OPERATING_HOURS, ...data.operating_hours });
      }

      // Cancellation & No-Show
      setCancellationLockWindow(Number(notifSettings.cancellation_lock_window_hours ?? 1));
      setNoShowGracePeriod(Number(notifSettings.no_show_grace_period_minutes ?? 1));
      setAutoFlagNoShow(notifSettings.auto_flag_no_shows ?? true);
      setRepeatNoShowThreshold(Number(notifSettings.repeat_no_show_threshold ?? 1));
      setLateArrivalBehavior(notifSettings.late_arrival_behavior ?? 'late_arrival_action');
    } catch (err) {
      console.error('Failed to fetch settings:', err);
    }
  }, []);

  const fetchServicesList = useCallback(async () => {
    try {
      const data = await getServices({ includeInactive: true });
      const list = data || [];
      setServices(list);
      setInitialServices(list);
    } catch (err) {
      console.error('Failed to fetch services:', err);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      setIsLoading(true);
      await Promise.all([fetchSettingsData(), fetchServicesList()]);
      setIsLoading(false);
    };
    init();
  }, [fetchSettingsData, fetchServicesList]);

  // Handle Logo Upload via FileReader
  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const check = validateImageFile(file, {
      maxSizeBytes: 2 * 1024 * 1024,
      allowedTypes: ['image/png', 'image/jpeg', 'image/webp'],
    });
    if (!check.valid) {
      showToast(check.error, 'warning');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setClinicLogo(reader.result);
      showToast('Logo uploaded. Click Save Changes to apply.', 'info');
    };
    reader.readAsDataURL(file);
  };

  // Operating Hours updater
  const updateDayHours = (dayId, field, value) => {
    setOperatingHours((prev) => ({
      ...prev,
      [dayId]: {
        ...prev[dayId],
        [field]: value,
      },
    }));
  };

  // Main Save Settings
  const handleSave = async () => {
    setSettingsErrors({});
    setServiceError('');

    if (activeSubTab !== 'services') {
      const validation = validateWithSchema(clinicSettingsSchema, {
        clinic_name: clinicName,
        clinic_phone: clinicPhone,
        clinic_address: clinicAddress,
        email_reply_to: emailReplyTo,
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        smtp_username: smtpUsername,
        smtp_from_address: smtpFromAddress || emailFromAddress,
        smtp_from_name: emailFromName,
      });

      const nextErrors = { ...(validation.errors || {}) };

      if (clinicEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clinicEmail.trim())) {
        nextErrors.email = 'Please enter a valid clinic email address.';
      }

      if (smtpEnabled && !smtpHost.trim()) {
        nextErrors.smtp_host = 'SMTP host is required when custom SMTP is enabled.';
      }

      for (const day of DAYS_OF_WEEK) {
        const sched = operatingHours[day.id];
        if (sched?.enabled) {
          const openMin = parseTimeToMinutes(sched.open);
          const closeMin = parseTimeToMinutes(sched.close);
          if (!Number.isNaN(openMin) && !Number.isNaN(closeMin) && openMin >= closeMin) {
            nextErrors[`operating_hours.${day.id}`] = `${day.label}: opening time must be before closing time.`;
          }
        }
      }

      if (Object.keys(nextErrors).length > 0) {
        setSettingsErrors(nextErrors);
        showToast(Object.values(nextErrors)[0], 'warning');
        return;
      }
    }

    setIsSaving(true);
    try {
      const payload = {
        clinic_name: clinicName.trim(),
        contact_number: clinicPhone.trim(),
        address: clinicAddress.trim(),
        email: clinicEmail.trim(),
        logo_url: clinicLogo,
        branding_settings: {
          tagline: clinicTagline.trim(),
          website: clinicWebsite.trim(),
          operating_hours_text: operatingHoursText.trim(),
          logo_url: clinicLogo,
        },
        operating_hours: operatingHours,
        notification_settings: {
          messenger_enabled: messengerEnabled,
          messenger_handle: messengerHandle,
          email_enabled: emailEnabled,

          // Granular Email
          email_from_name: emailFromName.trim(),
          email_from_address: emailFromAddress.trim(),
          email_reply_to: emailReplyTo.trim(),
          email_footer: emailFooter,
          email_confirmation_enabled: emailConfirmationEnabled,
          email_reminder_enabled: emailReminderEnabled,
          email_auto_reply_enabled: emailAutoReplyEnabled,
          email_post_visit_enabled: emailPostVisitEnabled,
          email_subject_approved: emailSubjectApproved,
          email_body_approved: emailBodyApproved,
          email_subject_cancelled: emailSubjectCancelled,
          email_body_cancelled: emailBodyCancelled,

          // SMTP (omit smtp_password when blank so redacted saved password is preserved)
          smtp_enabled: smtpEnabled,
          smtp_host: smtpHost.trim(),
          smtp_port: smtpPort,
          smtp_username: smtpUsername.trim(),
          ...(smtpPassword.trim() ? { smtp_password: smtpPassword } : {}),
          smtp_encryption: smtpEncryption,
          smtp_from_address: smtpFromAddress.trim(),

          // Schedule & Booking Rules
          buffer_time: bufferTime,
          daily_appointment_cap: dailyCap,
          advance_booking_limit: advanceLimit,
          allow_same_day_booking: allowSameDay,
          auto_confirm_appointments: autoConfirm,
          available_rooms: availableRooms,
          booking_policy_notice: bookingPolicyNotice,

          // Cancellation & No-Show
          cancellation_lock_window_hours: cancellationLockWindow,
          no_show_grace_period_minutes: noShowGracePeriod,
          auto_flag_no_shows: autoFlagNoShow,
          repeat_no_show_threshold: repeatNoShowThreshold,
          late_arrival_behavior: lateArrivalBehavior,
        },
      };

      if (activeSubTab === 'services') {
        const initialById = new Map(initialServices.map((s) => [s.id, s]));
        const updates = [];

        for (const svc of services) {
          const isEditingThis = editingServiceId === svc.id;
          let nextName = svc.service_name;
          let nextCategory = svc.category;
          let nextDuration = svc.duration_minutes;
          let nextPrice = parseFloat(svc.price);

          if (isEditingThis) {
            const svcCheck = validateWithSchema(serviceSchema, {
              service_name: editingServiceName,
              price: editingServicePrice,
              duration_minutes: editingServiceDuration,
            });
            if (!svcCheck.success) {
              const errMsg = Object.values(svcCheck.errors)[0] || 'Please fix the service details.';
              setServiceError(errMsg);
              showToast(errMsg, 'warning');
              return;
            }
            nextName = svcCheck.data.service_name;
            nextCategory = editingServiceCategory;
            nextDuration = svcCheck.data.duration_minutes;
            nextPrice = svcCheck.data.price;
          }

          const nextActive = Boolean(svc.is_active ?? true);

          const orig = initialById.get(svc.id);
          const changed =
            !orig ||
            orig.service_name !== nextName ||
            (orig.category || 'General Dentistry') !== (nextCategory || 'General Dentistry') ||
            Number(orig.duration_minutes ?? 45) !== Number(nextDuration ?? 45) ||
            parseFloat(orig.price) !== nextPrice ||
            Boolean(orig.is_active ?? true) !== nextActive;

          if (changed) {
            updates.push(
              updateService(svc.id, nextName, nextPrice, {
                category: nextCategory || 'General Dentistry',
                duration_minutes: Number(nextDuration ?? 45),
                is_active: nextActive,
              })
            );
          }
        }

        if (updates.length > 0) {
          await Promise.all(updates);
          await fetchServicesList();
        }
        setEditingServiceId(null);
        setSaveSuccess(true);
        showToast('Services and pricing updated successfully!', 'success');
        timersRef.current.push(setTimeout(() => setSaveSuccess(false), 2500));
        return;
      }

      const response = await updateSettings(payload);
      if (onClinicUpdate) {
        onClinicUpdate(response.clinic);
      }
      setClinicData(response.clinic);
      if (smtpPassword.trim() || response.clinic?.notification_settings?.has_smtp_password) {
        setHasSmtpPassword(true);
        setSmtpPassword('');
      }
      setSaveSuccess(true);
      showToast('Clinic settings updated successfully!', 'success');
      timersRef.current.push(setTimeout(() => setSaveSuccess(false), 2500));
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setSettingsErrors(err.fieldErrors);
      }
      showToast('Error saving settings: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Discard changes and revert to loaded clinicData / initialServices
  const handleDiscardChanges = () => {
    if (activeSubTab === 'services') {
      setServices(initialServices);
      setEditingServiceId(null);
      setShowAddForm(false);
      showToast('Service changes discarded.', 'info');
      return;
    }

    if (!clinicData) return;
    setClinicName(clinicData.clinic_name || 'PIVODENT');
    setClinicPhone(clinicData.contact_number || '+63 92 8123 4567');
    setClinicEmail(clinicData.email || 'info@pivodent.com');
    setClinicAddress(clinicData.address || '123 Dental Avenue, Makati City, Metro Manila');
    setClinicLogo(clinicData.logo_url || '');

    const branding = clinicData.branding_settings || {};
    setClinicTagline(branding.tagline || 'Dental Clinic');
    setClinicWebsite(branding.website || 'www.pivodent.com');
    setOperatingHoursText(branding.operating_hours_text || clinicData.operating_hours_text || 'Mon - Sat: 9:00 AM - 6:00 PM');

    const notifSettings = clinicData.notification_settings || {};
    setCancellationLockWindow(Number(notifSettings.cancellation_lock_window_hours ?? 1));
    setNoShowGracePeriod(Number(notifSettings.no_show_grace_period_minutes ?? 1));
    setAutoFlagNoShow(notifSettings.auto_flag_no_shows ?? true);
    setRepeatNoShowThreshold(Number(notifSettings.repeat_no_show_threshold ?? 1));
    setAutoConfirm(notifSettings.auto_confirm_appointments ?? true);
    setLateArrivalBehavior(notifSettings.late_arrival_behavior ?? 'late_arrival_action');
    showToast('Changes discarded.', 'info');
  };

  // Services Catalog handlers
  const handleAddService = async (e) => {
    e.preventDefault();
    if (isAddingService) return;
    setServiceError('');

    const check = validateWithSchema(serviceSchema, {
      service_name: newServiceName,
      price: newServicePrice,
      duration_minutes: newServiceDuration,
    });
    if (!check.success) {
      const errMsg = Object.values(check.errors)[0] || 'Please check the service details.';
      setServiceError(errMsg);
      showToast(errMsg, 'warning');
      return;
    }

    setIsAddingService(true);
    try {
      await addService(check.data.service_name, check.data.price, {
        category: newServiceCategory || 'General Dentistry',
        duration_minutes: check.data.duration_minutes,
      });
      showToast('Treatment added to catalog.', 'success');
      setNewServiceName('');
      setNewServiceCategory('Preventive');
      setNewServiceDuration('30');
      setNewServicePrice('');
      setServiceError('');
      setShowAddForm(false);
      await fetchServicesList();
    } catch (err) {
      setServiceError(err.message || 'Error adding treatment.');
      showToast('Error adding treatment: ' + err.message, 'error');
    } finally {
      setIsAddingService(false);
    }
  };

  const startEditing = (svc) => {
    setServiceError('');
    setEditingServiceId(svc.id);
    setEditingServiceName(svc.service_name);
    setEditingServiceCategory(svc.category || 'General Dentistry');
    setEditingServiceDuration(String(svc.duration_minutes ?? 30));
    setEditingServicePrice(String(svc.price));
  };

  const saveInlineEdit = async (svc) => {
    if (editingServiceId !== svc.id || isUpdatingService) return;
    setServiceError('');

    const check = validateWithSchema(serviceSchema, {
      service_name: editingServiceName,
      price: editingServicePrice,
      duration_minutes: editingServiceDuration,
    });
    if (!check.success) {
      const errMsg = Object.values(check.errors)[0] || 'Please fix the service details.';
      setServiceError(errMsg);
      showToast(errMsg, 'warning');
      return;
    }

    const nameToSave = check.data.service_name;
    const priceToSave = check.data.price;
    const durationToSave = check.data.duration_minutes;
    const categoryToSave = editingServiceCategory.trim() || 'General Dentistry';

    const changed =
      nameToSave !== svc.service_name ||
      priceToSave !== parseFloat(svc.price) ||
      durationToSave !== Number(svc.duration_minutes ?? 45) ||
      categoryToSave !== (svc.category || 'General Dentistry');

    if (changed) {
      setIsUpdatingService(true);
      try {
        await updateService(svc.id, nameToSave, priceToSave, {
          category: categoryToSave,
          duration_minutes: durationToSave,
          is_active: Boolean(svc.is_active ?? true),
        });
        showToast('Treatment updated.', 'success');
        await fetchServicesList();
      } catch (err) {
        setServiceError(err.message || 'Error updating treatment.');
        showToast('Error updating treatment: ' + err.message, 'error');
        return;
      } finally {
        setIsUpdatingService(false);
      }
    }
    setEditingServiceId(null);
  };

  const handleToggleServiceActive = (serviceId) => {
    setServices((prev) =>
      prev.map((item) =>
        item.id === serviceId
          ? { ...item, is_active: !(item.is_active ?? true) }
          : item
      )
    );
  };

  const portalSlug =
    clinicData?.slug ||
    clinicData?.tenant?.subdomain ||
    (clinicName || 'bright-dental-clinic')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') ||
    `clinic-${clinicData?.id || '1'}`;

  const fullPortalUrl = `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'}/book/${portalSlug}`;
  const displayPortalUrl = fullPortalUrl.replace(/^https?:\/\//, '');

  const lastModifiedLabel = (() => {
    if (saveSuccess) return 'Last modified just now';
    if (!clinicData?.updated_at) return 'Last modified just now';
    const updatedDate = new Date(clinicData.updated_at);
    if (Number.isNaN(updatedDate.getTime())) return 'Last modified just now';
    return `Last modified ${updatedDate.toLocaleDateString()} at ${updatedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  })();

  const handleCopyPortalLink = async () => {
    try {
      await navigator.clipboard.writeText(fullPortalUrl);
      setCopiedPortalLink(true);
      showToast('Patient portal link copied to clipboard.', 'success');
      timersRef.current.push(setTimeout(() => setCopiedPortalLink(false), 2000));
    } catch {
      showToast('Unable to copy link automatically. Please copy it manually.', 'warning');
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-slate-500 gap-4 min-h-[50vh]">
        <div className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-[#0E3F39] animate-spin" />
        <p className="text-sm font-semibold text-[#0E3F39]" style={{ fontFamily: "'DM Sans', sans-serif" }}>Loading clinic settings...</p>
      </div>
    );
  }

  return (
    <div
      className="w-full min-h-full bg-[#f3f8f7] px-4 md:px-[20px] pt-[15px] pb-[25px] flex flex-col gap-[10px]"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* BEGIN: HorizontalTabNavigation matching Figma 1622:23199 */}
      <nav
        aria-label="Settings Categories"
        className="w-full bg-white rounded-[13px] p-[5px] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-[4px]"
        style={{ boxShadow: '0px 3px 5px rgba(36, 95, 89, 0.03)' }}
        data-purpose="sub-navigation-tabs"
      >
        {SETTINGS_TABS.map((tab) => {
          const isActive = activeSubTab === tab.id;
          const iconFilterClass = tab.iconIsWhite
            ? isActive
              ? ''
              : '[filter:brightness(0)_saturate(100%)_invert(58%)_sepia(11%)_saturate(468%)_hue-rotate(126deg)_brightness(93%)_contrast(89%)]'
            : isActive
              ? 'brightness-0 invert'
              : '';

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSubTabChange(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              style={isActive ? ACTIVE_TAB_STYLE : undefined}
              className={`min-h-[42px] px-[10px] py-[7px] rounded-[9px] flex items-center justify-center gap-[7px] transition-all cursor-pointer ${
                isActive ? '' : 'hover:bg-[#f3f8f7]'
              }`}
            >
              <img
                src={tab.icon}
                alt=""
                width={16}
                height={16}
                className={`shrink-0 ${iconFilterClass}`}
              />
              <span
                className={`text-[14px] font-semibold leading-[20px] whitespace-nowrap truncate ${
                  isActive ? 'text-white' : 'text-[#7d9290]'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
      {/* END: HorizontalTabNavigation */}

      {/* BEGIN: Action Bar / Settings Header (matching Figma 1:1) */}
      {activeSubTab === 'commu' && (
        <div className="self-stretch h-11 px-3.5 bg-white rounded-xl shadow-[0px_1px_2px_0px_rgba(15,41,64,0.04)] outline-1 -outline-offset-1 outline-slate-200 flex justify-between items-center overflow-hidden">
          <div className="flex justify-start items-center gap-2.5">
            <div className="size-5 relative overflow-hidden flex items-center justify-center">
              <ChatCircleText size={18} weight="bold" className="text-slate-700" />
            </div>
            <div className="text-slate-900 text-sm font-bold font-['Work_Sans'] leading-tight">
              Patient Communication Channels
            </div>
          </div>

          {onLaunchWizard && (
            <button
              type="button"
              onClick={onLaunchWizard}
              className="h-10 px-3 bg-white rounded-lg shadow-[0px_1px_2px_0px_rgba(15,41,64,0.05)] outline-1 -outline-offset-1 outline-slate-200 flex justify-center items-center gap-1.5 overflow-hidden text-slate-700 text-xs font-semibold font-['Inter'] leading-none hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Sparkle size={13} weight="fill" className="text-emerald-700" />
              <span>Setup Wizard</span>
            </button>
          )}
        </div>
      )}
      {/* END: Action Bar / Settings Header */}

      {/* ========================================================================= */}
      {/* TAB 1: GENERAL INFO (Figma 1622:23068) */}
      {/* ========================================================================= */}
      {activeSubTab === 'general' && (
        <div className="w-full flex flex-col gap-[15px] animate-fadeIn">
          {/* BEGIN: Clinic Logo Card (1622:23070) */}
          <article
            className="w-full bg-white border border-[#dfeae8] rounded-[13px] overflow-hidden"
            style={{ boxShadow: '0px 3px 10px 0px rgba(36, 95, 89, 0.03)' }}
          >
            <div className="border-b border-[#edf2f1] px-[16px] pt-[14px] pb-[9px] flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-col gap-[5px]">
                <h3 className="text-[#021916] text-[14px] font-bold leading-[12px] tracking-[0.4px] uppercase">
                  Clinic logo
                </h3>
                <p className="text-[#7d9290] text-[10px] font-normal leading-[16px] pt-[3px]">
                  Used in reports, PDFs, and patient communications.
                </p>
              </div>
              <div className="bg-[#f7faf9] border border-[#dfe8e7] rounded-[7px] px-[8px] py-[5px] shrink-0">
                <span className="block text-[#8a9c99] text-[10px] font-normal leading-[12px] whitespace-nowrap">
                  Recommended: 400×400px (PNG, JPG, WebP)
                </span>
              </div>
            </div>

            <div className="px-[16px] py-[13px] flex items-start gap-[13px]">
              {/* Logo Preview Box (1622:23080) */}
              <div className="size-[48px] bg-[#f8fbfa] border border-[#dfeae8] rounded-[10px] flex items-center justify-center shrink-0">
                <div
                  className="size-[38px] bg-white border border-[#b9d3d0] rounded-[11px] flex items-center justify-center overflow-hidden"
                  style={{ boxShadow: '0px 4px 12px 0px rgba(23, 76, 72, 0.08)' }}
                >
                  {clinicLogo ? (
                    <img src={clinicLogo} alt="Clinic Logo" className="size-full object-contain p-0.5" />
                  ) : (
                    <img
                      src={assets.figmaSettingsLogoPlaceholder}
                      alt="Default Clinic Logo"
                      width={30}
                      height={30}
                      className="shrink-0"
                    />
                  )}
                </div>
              </div>

              {/* Upload Controls (1622:23086) */}
              <div className="flex flex-col items-start min-w-0">
                <h4 className="text-[#102f2e] text-[14px] font-bold leading-[20px]">
                  Current logo
                </h4>
                <p className="text-[#7d9290] text-[10px] font-normal leading-[16px] pt-[3px]">
                  Visible across online bookings, confirmations, and invoices.
                </p>
                <div className="pt-[7px]">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-white border border-[#d9e7e5] hover:border-[#236e69]/40 hover:bg-[#f3f8f7] rounded-[7px] px-[9px] py-[6px] inline-flex items-center gap-[5px] text-[#236e69] text-[11px] font-semibold leading-[12px] transition-colors cursor-pointer"
                  >
                    <img
                      src={assets.figmaSettingsUpload}
                      alt=""
                      width={13}
                      height={13}
                      className="shrink-0"
                    />
                    <span>Upload new logo</span>
                  </button>
                </div>
              </div>
            </div>
          </article>
          {/* END: Clinic Logo Card */}

          {/* BEGIN: Clinic Information Form Card (1622:23096) */}
          <article
            className="w-full bg-white border border-[#dfeae8] rounded-[13px] overflow-hidden"
            style={{ boxShadow: '0px 3px 10px 0px rgba(36, 95, 89, 0.03)' }}
          >
            <div className="border-b border-[#edf2f1] px-[16px] pt-[14px] pb-[9px] flex flex-col gap-[5px]">
              <h3 className="text-[#021916] text-[14px] font-bold leading-[12px] tracking-[0.4px] uppercase">
                Clinic information
              </h3>
              <p className="text-[#7d9290] text-[10px] font-normal leading-[16px] pt-[3px]">
                Public-facing contact information and business profile details.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSave();
              }}
            >
              <div className="px-[16px] py-[13px] grid grid-cols-1 md:grid-cols-2 gap-x-[10px] gap-y-[10px]">
                {/* Clinic name */}
                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#5b7775] text-[10px] font-semibold leading-[16px]" htmlFor="clinic-name">
                    Clinic name <span className="text-[#d53620]">*</span>
                  </label>
                  <input
                    id="clinic-name"
                    name="clinic_name"
                    type="text"
                    maxLength={150}
                    value={clinicName}
                    onChange={(e) => {
                      setClinicName(e.target.value);
                      if (settingsErrors.clinic_name) setSettingsErrors((p) => ({ ...p, clinic_name: '' }));
                    }}
                    placeholder="Bright Dental Clinic"
                    required
                    className={`w-full min-h-[39px] px-[11px] rounded-[9px] border bg-[#fbfdfd] text-[#315451] text-[12px] font-medium leading-[16px] placeholder:text-[#95a4a2] focus:outline-none focus:border-[#17918c] focus:bg-white transition-colors ${
                      settingsErrors.clinic_name ? 'border-rose-400' : 'border-[#dbe8e6]'
                    }`}
                  />
                  {settingsErrors.clinic_name && (
                    <p className="text-[11px] text-rose-600 font-medium">{settingsErrors.clinic_name}</p>
                  )}
                </div>

                {/* Tagline / Subtitle */}
                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#5b7775] text-[10px] font-semibold leading-[16px]" htmlFor="tagline">
                    Tagline / Subtitle
                  </label>
                  <input
                    id="tagline"
                    name="tagline"
                    type="text"
                    value={clinicTagline}
                    onChange={(e) => setClinicTagline(e.target.value)}
                    placeholder="Modern care for every smile"
                    className="w-full min-h-[39px] px-[11px] rounded-[9px] border border-[#dbe8e6] bg-[#fbfdfd] text-[#315451] text-[12px] font-medium leading-[16px] placeholder:text-[#95a4a2] focus:outline-none focus:border-[#17918c] focus:bg-white transition-colors"
                  />
                </div>

                {/* Phone number */}
                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#5b7775] text-[10px] font-semibold leading-[16px]" htmlFor="phone">
                    Phone number <span className="text-[#d53620]">*</span>
                  </label>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    maxLength={25}
                    value={clinicPhone}
                    onChange={(e) => {
                      setClinicPhone(e.target.value);
                      if (settingsErrors.clinic_phone || settingsErrors.contact_number) {
                        setSettingsErrors((p) => ({ ...p, clinic_phone: '', contact_number: '' }));
                      }
                    }}
                    placeholder="+63 2 8123 4567"
                    required
                    className={`w-full min-h-[39px] px-[11px] rounded-[9px] border bg-[#fbfdfd] text-[#315451] text-[12px] font-medium leading-[16px] placeholder:text-[#95a4a2] focus:outline-none focus:border-[#17918c] focus:bg-white transition-colors ${
                      settingsErrors.clinic_phone || settingsErrors.contact_number ? 'border-rose-400' : 'border-[#dbe8e6]'
                    }`}
                  />
                  {(settingsErrors.clinic_phone || settingsErrors.contact_number) && (
                    <p className="text-[11px] text-rose-600 font-medium">
                      {settingsErrors.clinic_phone || settingsErrors.contact_number}
                    </p>
                  )}
                </div>

                {/* Email address */}
                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#5b7775] text-[10px] font-semibold leading-[16px]" htmlFor="email">
                    Email address
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    maxLength={255}
                    value={clinicEmail}
                    onChange={(e) => {
                      setClinicEmail(e.target.value);
                      if (settingsErrors.email) setSettingsErrors((p) => ({ ...p, email: '' }));
                    }}
                    placeholder="clinic@brightdental.com"
                    className={`w-full min-h-[39px] px-[11px] rounded-[9px] border bg-[#fbfdfd] text-[#315451] text-[12px] font-medium leading-[16px] placeholder:text-[#95a4a2] focus:outline-none focus:border-[#17918c] focus:bg-white transition-colors ${
                      settingsErrors.email ? 'border-rose-400' : 'border-[#dbe8e6]'
                    }`}
                  />
                  {settingsErrors.email && (
                    <p className="text-[11px] text-rose-600 font-medium">{settingsErrors.email}</p>
                  )}
                </div>

                {/* Website */}
                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#5b7775] text-[10px] font-semibold leading-[16px]" htmlFor="website">
                    Website
                  </label>
                  <input
                    id="website"
                    name="website"
                    type="text"
                    value={clinicWebsite}
                    onChange={(e) => setClinicWebsite(e.target.value)}
                    placeholder="www.brightdental.com"
                    className="w-full min-h-[39px] px-[11px] rounded-[9px] border border-[#dbe8e6] bg-[#fbfdfd] text-[#315451] text-[12px] font-medium leading-[16px] placeholder:text-[#95a4a2] focus:outline-none focus:border-[#17918c] focus:bg-white transition-colors"
                  />
                </div>

                {/* Operating hours */}
                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#5b7775] text-[10px] font-semibold leading-[16px]" htmlFor="operating-hours">
                    Operating hours
                  </label>
                  <input
                    id="operating-hours"
                    name="operating_hours"
                    type="text"
                    value={operatingHoursText}
                    onChange={(e) => setOperatingHoursText(e.target.value)}
                    placeholder="Mon – Sat: 9:00 AM – 6:00 PM"
                    className="w-full min-h-[39px] px-[11px] rounded-[9px] border border-[#dbe8e6] bg-[#fbfdfd] text-[#315451] text-[12px] font-medium leading-[16px] placeholder:text-[#95a4a2] focus:outline-none focus:border-[#17918c] focus:bg-white transition-colors"
                  />
                </div>

                {/* Clinic address (Full Width) */}
                <div className="flex flex-col gap-[6px] md:col-span-2">
                  <label className="text-[#5b7775] text-[10px] font-semibold leading-[16px]" htmlFor="address">
                    Clinic address
                  </label>
                  <input
                    id="address"
                    name="address"
                    type="text"
                    value={clinicAddress}
                    onChange={(e) => setClinicAddress(e.target.value)}
                    placeholder="123 Rizal St., Makati City"
                    required
                    className="w-full min-h-[39px] px-[11px] rounded-[9px] border border-[#dbe8e6] bg-[#fbfdfd] text-[#315451] text-[12px] font-medium leading-[16px] placeholder:text-[#95a4a2] focus:outline-none focus:border-[#17918c] focus:bg-white transition-colors"
                  />
                </div>
              </div>

              {/* Card Footer Actions (1622:23140) */}
              <div className="px-[16px]">
                <div className="border-t border-[#edf2f1] py-[12px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-[#95a4a2] text-[10px] font-medium leading-[16px] uppercase">
                    {lastModifiedLabel}
                  </p>
                  <div className="flex items-center gap-[6px]">
                    <button
                      type="button"
                      onClick={handleDiscardChanges}
                      className="bg-white border border-[#d6e6e4] hover:bg-[#f3f8f7] h-[40px] min-h-[36px] px-[15px] rounded-[10px] flex items-center justify-center text-[#3f6562] text-[14px] font-bold leading-[20px] transition-colors cursor-pointer"
                    >
                      Discard changes
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      style={SAVE_BUTTON_STYLE}
                      className="border border-[#218f8a] h-[40px] px-[15px] rounded-[10px] flex items-center justify-center gap-1.5 text-white text-[14px] font-bold leading-[20px] transition-all hover:brightness-105 active:scale-[0.99] cursor-pointer disabled:opacity-50"
                    >
                      {saveSuccess ? (
                        <>
                          <CheckCircle size={15} weight="bold" />
                          <span>Saved!</span>
                        </>
                      ) : (
                        <span>{isSaving ? 'Saving...' : 'Save changes'}</span>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </article>
          {/* END: Clinic Information Form Card */}

          {/* BEGIN: Common Patient Portal Link Card (1622:23151) */}
          <article
            className="w-full bg-white border border-[#dfeae8] rounded-[13px] px-[16px] py-[15px] flex flex-col md:flex-row md:items-center justify-between gap-[12px]"
            style={{ boxShadow: '0px 3px 10px 0px rgba(36, 95, 89, 0.03)' }}
          >
            <div className="flex flex-col gap-[2px] min-w-0">
              <p className="text-[#17918c] text-[12px] font-medium leading-[16px] uppercase">
                Common patient portal link
              </p>
              <h3 className="text-[#315451] text-[14px] font-normal leading-[20px] pt-[4px]">
                Share one secure link for all patient bookings
              </h3>
              <p className="text-[#7d9290] text-[12px] font-normal leading-[16px] pt-[4px]">
                Patients can book, check status, reschedule, or cancel without an account.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-[12px] shrink-0">
              <a
                href={fullPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open patient booking portal in new tab"
                className="bg-[#edf7f6] hover:bg-[#e0f2f0] transition-colors rounded-[8px] h-[30px] px-[11px] flex items-center max-w-full overflow-hidden"
              >
                <span className="font-['Consolas',ui-monospace,SFMono-Regular,Menlo,Monaco,monospace] text-[#216d68] hover:underline text-[11px] leading-[14px] truncate">
                  {displayPortalUrl}
                </span>
              </a>
              <a
                href={fullPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-white border border-[#d6e6e4] hover:bg-[#f3f8f7] rounded-[9px] h-[36px] min-h-[36px] px-[14px] flex items-center justify-center gap-1.5 text-[#17918c] text-[12px] font-semibold leading-[16px] transition-colors cursor-pointer shrink-0"
              >
                <span>Open portal</span>
              </a>
              <button
                type="button"
                onClick={handleCopyPortalLink}
                className="bg-white border border-[#d6e6e4] hover:bg-[#f3f8f7] rounded-[9px] h-[36px] min-h-[36px] px-[14px] flex items-center justify-center gap-1.5 text-[#416563] text-[12px] font-semibold leading-[16px] transition-colors cursor-pointer shrink-0"
              >
                {copiedPortalLink ? (
                  <>
                    <Check size={13} weight="bold" className="text-[#17918c]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <span>Copy link</span>
                )}
              </button>
            </div>
          </article>
          {/* END: Common Patient Portal Link Card */}
        </div>
      )}

          {/* ========================================================================= */}
          {/* TAB 2: COMMUNICATION CHANNELS */}
          {/* ========================================================================= */}
          {activeSubTab === 'commu' && (
            <div className="w-full flex flex-col gap-4 animate-fadeIn">
              
              {/* Channel 1: Facebook Messenger Integration */}
              <FacebookIntegration
                clinicData={clinicData || {}}
                messengerEnabled={messengerEnabled}
                onToggleMessenger={(val) => setMessengerEnabled(val)}
                onIntegrationUpdate={(integration) => {
                  fetchSettingsData();
                  if (integration) {
                    setMessengerHandle(integration.fb_page_name || integration.fb_page_id || '');
                    setMessengerEnabled(true);
                  } else {
                    setMessengerHandle('');
                    setMessengerEnabled(false);
                  }
                }}
              />

              {/* Channel 2: Email Notifications Integration */}
              <EmailIntegration
                clinicData={clinicData || {}}
                clinicLogo={clinicLogo}
                emailEnabled={emailEnabled}
                setEmailEnabled={setEmailEnabled}
                emailFromName={emailFromName}
                setEmailFromName={setEmailFromName}
                emailFromAddress={emailFromAddress}
                setEmailFromAddress={setEmailFromAddress}
                emailReplyTo={emailReplyTo}
                setEmailReplyTo={setEmailReplyTo}
                emailConfirmationEnabled={emailConfirmationEnabled}
                setEmailConfirmationEnabled={setEmailConfirmationEnabled}
                emailReminderEnabled={emailReminderEnabled}
                setEmailReminderEnabled={setEmailReminderEnabled}
                emailAutoReplyEnabled={emailAutoReplyEnabled}
                setEmailAutoReplyEnabled={setEmailAutoReplyEnabled}
                smtpHost={smtpHost}
                setSmtpHost={setSmtpHost}
                smtpPort={smtpPort}
                setSmtpPort={setSmtpPort}
                smtpUsername={smtpUsername}
                setSmtpUsername={setSmtpUsername}
                smtpPassword={smtpPassword}
                setSmtpPassword={setSmtpPassword}
                hasSmtpPassword={hasSmtpPassword}
                smtpEncryption={smtpEncryption}
                setSmtpEncryption={setSmtpEncryption}
                emailSubjectApproved={emailSubjectApproved}
                emailBodyApproved={emailBodyApproved}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: SCHEDULE & BOOKING RULES */}
          {/* ========================================================================= */}
          {activeSubTab === 'schedule' && (
            <div className="w-full flex flex-col gap-4 animate-fadeIn">

              {/* Card 1: Booking Rules */}
              <div
                className="w-full bg-white rounded-[10px] p-5 flex flex-col"
                style={{
                  boxShadow: '0px 0px 4px rgba(0, 0, 0, 0.10)',
                  outline: '1.33px #F9FAFB solid',
                  outlineOffset: '-1.33px',
                }}
              >
                {/* 1. Buffer Between Appointments */}
                <div className="w-full py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[rgba(0,0,0,0.10)]">
                  <div className="flex flex-col">
                    <span
                      style={{
                        color: '#1E2939',
                        fontSize: 14,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '500',
                        lineHeight: '20px',
                      }}
                    >
                      Buffer Between Appointments
                    </span>
                    <span
                      style={{
                        color: '#99A1AF',
                        fontSize: 12,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '400',
                        lineHeight: '16.5px',
                      }}
                    >
                      Gap automatically added after each appointment.
                    </span>
                  </div>

                  <div
                    className="w-50 h-10 px-3 rounded-[5px] flex items-center justify-between bg-white cursor-pointer"
                    style={{
                      outline: '1.33px #E5E7EB solid',
                      outlineOffset: '-1.33px',
                    }}
                  >
                    <select
                      value={bufferTime}
                      onChange={(e) => setBufferTime(e.target.value)}
                      className="w-full bg-transparent text-xs font-medium text-[#1E2939] focus:outline-none cursor-pointer"
                    >
                      <option value="15 minutes">15 minutes</option>
                      <option value="30 minutes">30 minutes</option>
                      <option value="45 minutes">45 minutes</option>
                      <option value="60 minutes">60 minutes</option>
                    </select>
                  </div>
                </div>

                {/* 2. Daily Appointment Cap */}
                <div className="w-full py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[rgba(0,0,0,0.10)]">
                  <div className="flex flex-col">
                    <span
                      style={{
                        color: '#1E2939',
                        fontSize: 14,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '500',
                        lineHeight: '20px',
                      }}
                    >
                      Daily Appointment Cap
                    </span>
                    <span
                      style={{
                        color: '#99A1AF',
                        fontSize: 12,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '400',
                        lineHeight: '16.5px',
                      }}
                    >
                      Maximum appointments per day across all dentists.
                    </span>
                  </div>

                  <div className="w-50 flex items-center gap-2">
                    <div
                      className="flex-1 h-8.75 px-3 rounded-[5px] flex items-center justify-between bg-white"
                      style={{
                        outline: '1.33px #E5E7EB solid',
                        outlineOffset: '-1.33px',
                      }}
                    >
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={dailyCap}
                        onChange={(e) => setDailyCap(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full text-sm font-normal text-[#1E2939] focus:outline-none"
                      />
                      <div className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => setDailyCap((prev) => prev + 1)}
                          className="text-[10px] text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          onClick={() => setDailyCap((prev) => Math.max(1, prev - 1))}
                          className="text-[10px] text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          ▼
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Advance Booking Limit */}
                <div className="w-full py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[rgba(0,0,0,0.10)]">
                  <div className="flex flex-col">
                    <span
                      style={{
                        color: '#1E2939',
                        fontSize: 14,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '500',
                        lineHeight: '20px',
                      }}
                    >
                      Advance Booking Limit
                    </span>
                    <span
                      style={{
                        color: '#99A1AF',
                        fontSize: 12,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '400',
                        lineHeight: '16.5px',
                      }}
                    >
                      How far in advance patients can book.
                    </span>
                  </div>

                  <div
                    className="w-50 h-10 px-3 rounded-[5px] flex items-center justify-between bg-white cursor-pointer"
                    style={{
                      outline: '1.33px #E5E7EB solid',
                      outlineOffset: '-1.33px',
                    }}
                  >
                    <select
                      value={advanceLimit}
                      onChange={(e) => setAdvanceLimit(e.target.value)}
                      className="w-full bg-transparent text-xs font-medium text-[#1E2939] focus:outline-none cursor-pointer"
                    >
                      <option value="1 week">1 week</option>
                      <option value="2 weeks">2 weeks</option>
                      <option value="4 weeks">4 weeks (1 month)</option>
                      <option value="8 weeks">8 weeks (2 months)</option>
                      <option value="12 weeks">12 weeks (3 months)</option>
                      <option value="6 months">6 months</option>
                      <option value="1 year">1 year (12 months)</option>
                    </select>
                  </div>
                </div>

                {/* 4. Allow Same-Day Booking */}
                <div className="w-full py-3 flex items-center justify-between border-b border-[rgba(0,0,0,0.10)]">
                  <div className="flex flex-col">
                    <span
                      style={{
                        color: '#1E2939',
                        fontSize: 14,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '500',
                        lineHeight: '20px',
                      }}
                    >
                      Allow Same-Day Booking
                    </span>
                    <span
                      style={{
                        color: '#99A1AF',
                        fontSize: 12,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '400',
                        lineHeight: '16px',
                      }}
                    >
                      Patients can book appointments for today.
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAllowSameDay(!allowSameDay)}
                    className="w-15 p-0.75 rounded-full transition-colors flex items-center cursor-pointer"
                    style={{
                      background: allowSameDay ? '#1A8A7A' : '#CECECE',
                      justifyContent: allowSameDay ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <div className="w-4.5 h-4.5 bg-white rounded-full shadow-[0px_1px_2px_-1px_rgba(0,0,0,0.10),0px_1px_3px_rgba(0,0,0,0.10)]" />
                  </button>
                </div>

                {/* 5. Auto-Confirm Appointments */}
                <div className="w-full py-3 flex items-center justify-between border-b border-[rgba(0,0,0,0.10)]">
                  <div className="flex flex-col">
                    <span
                      style={{
                        color: '#1E2939',
                        fontSize: 14,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '500',
                        lineHeight: '20px',
                      }}
                    >
                      Auto-Confirm Appointments
                    </span>
                    <span
                      style={{
                        color: '#99A1AF',
                        fontSize: 12,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '400',
                        lineHeight: '16px',
                      }}
                    >
                      Bookings are instantly confirmed without staff approval.
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAutoConfirm(!autoConfirm)}
                    className="w-15 p-0.75 rounded-full transition-colors flex items-center cursor-pointer"
                    style={{
                      background: autoConfirm ? '#1A8A7A' : '#CECECE',
                      justifyContent: autoConfirm ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <div className="w-4.5 h-4.5 bg-white rounded-full shadow-[0px_1px_2px_-1px_rgba(0,0,0,0.10),0px_1px_3px_rgba(0,0,0,0.10)]" />
                  </button>
                </div>

                {/* 6. Available Room */}
                <div className="w-full py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span
                      style={{
                        color: '#1E2939',
                        fontSize: 14,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '500',
                        lineHeight: '20px',
                      }}
                    >
                      Available Room
                    </span>
                    <span
                      style={{
                        color: '#99A1AF',
                        fontSize: 12,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '400',
                        lineHeight: '16.5px',
                      }}
                    >
                      Rooms available in the clinic.
                    </span>
                  </div>

                  <div className="w-50 flex items-center gap-2">
                    <div
                      className="flex-1 h-8.75 px-3 rounded-[5px] flex items-center justify-between bg-white"
                      style={{
                        outline: '1.33px #E5E7EB solid',
                        outlineOffset: '-1.33px',
                      }}
                    >
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={availableRooms}
                        onChange={(e) => setAvailableRooms(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full text-sm font-normal text-[#1E2939] focus:outline-none"
                      />
                      <div className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => setAvailableRooms((prev) => prev + 1)}
                          className="text-[10px] text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          onClick={() => setAvailableRooms((prev) => Math.max(1, prev - 1))}
                          className="text-[10px] text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          ▼
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 7. Clinic Booking Policy & Patient Reminders */}
                <div className="w-full py-4 flex flex-col gap-2 border-t border-[rgba(0,0,0,0.10)] mt-2">
                  <div className="flex flex-col">
                    <span
                      style={{
                        color: '#1E2939',
                        fontSize: 14,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '500',
                        lineHeight: '20px',
                      }}
                    >
                      Clinic Booking Policy & Patient Reminders
                    </span>
                    <span
                      style={{
                        color: '#99A1AF',
                        fontSize: 12,
                        fontFamily: "'Work Sans', sans-serif",
                        fontWeight: '400',
                        lineHeight: '16.5px',
                      }}
                    >
                      Custom guidelines, rules, or requirements shown to patients on the booking portal (e.g. arrival times, valid IDs, HMO rules, down payments).
                    </span>
                  </div>

                  <textarea
                    rows={3}
                    value={bookingPolicyNotice}
                    onChange={(e) => setBookingPolicyNotice(e.target.value)}
                    placeholder="e.g. Strictly by appointment. Please arrive 15 minutes before your schedule. Valid government ID and HMO card required. Cancellations must be made at least 24 hours in advance."
                    className="w-full p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-[#1E2939] focus:outline-none focus:border-[#1A8A7A] focus:bg-white transition-all font-sans"
                  />
                </div>

              </div>

              {/* Card 2: Operating Hours */}
              <div
                className="w-full bg-white rounded-[10px] p-5 flex flex-col"
                style={{
                  boxShadow: '0px 0px 4px rgba(0, 0, 0, 0.10)',
                }}
              >
                <div
                  className="pb-4"
                  style={{
                    color: '#99A1AF',
                    fontSize: 14,
                    fontFamily: "'Work Sans', sans-serif",
                    fontWeight: '700',
                    lineHeight: '20px',
                  }}
                >
                  Operating Hours
                </div>

                {/* Days list */}
                <div className="flex flex-col divide-y divide-slate-100">
                  {DAYS_OF_WEEK.map((day) => {
                    const schedule = operatingHours[day.id] || { enabled: true, open: '08:00 AM', close: '05:00 PM' };
                    const dayErr = settingsErrors[`operating_hours.${day.id}`];
                    return (
                      <div key={day.id} className="py-3 flex flex-col gap-1.5">
                      <div
                        className="flex flex-col md:flex-row md:items-center justify-between gap-3"
                      >
                        {/* Day Toggle & Label */}
                        <div className="flex items-center gap-3 w-44">
                          <button
                            type="button"
                            onClick={() => updateDayHours(day.id, 'enabled', !schedule.enabled)}
                            className="w-11 h-6 p-0.5 rounded-full transition-colors flex items-center cursor-pointer shrink-0"
                            style={{
                              background: schedule.enabled ? '#2A9D8F' : '#CECECE',
                              justifyContent: schedule.enabled ? 'flex-end' : 'flex-start',
                            }}
                          >
                            <div className="w-5 h-5 bg-white rounded-full shadow-[0px_1px_2px_-1px_rgba(0,0,0,0.10),0px_1px_3px_rgba(0,0,0,0.10)]" />
                          </button>

                          <span
                            style={{
                              color: schedule.enabled ? '#0E3F39' : '#99A1AF',
                              fontSize: 12,
                              fontFamily: "'Work Sans', sans-serif",
                              fontWeight: '500',
                              lineHeight: '18px',
                            }}
                          >
                            {day.label}
                          </span>
                        </div>

                        {/* Start & End Time Range */}
                        <div className="flex items-center gap-3">
                          {/* Start Time Card */}
                          <div
                            className={`w-40 h-10 px-3 py-2 bg-white rounded-[5px] flex items-center justify-between ${
                              !schedule.enabled ? 'opacity-40 pointer-events-none' : ''
                            }`}
                            style={{
                              boxShadow: '0px 0px 4px rgba(150, 150, 150, 0.25)',
                            }}
                          >
                            <Clock size={16} className="text-[#0E3F39]" />
                            <select
                              value={schedule.open || '08:00 AM'}
                              disabled={!schedule.enabled}
                              onChange={(e) => updateDayHours(day.id, 'open', e.target.value)}
                              className="text-xs font-medium text-[#0E3F39] bg-transparent focus:outline-none cursor-pointer"
                            >
                              {TIME_OPTIONS.map((time) => (
                                <option key={time} value={time}>
                                  {time}
                                </option>
                              ))}
                            </select>
                          </div>

                          <span
                            style={{
                              color: '#99A1AF',
                              fontSize: 12,
                              fontFamily: "'Work Sans', sans-serif",
                              fontWeight: '500',
                              lineHeight: '18px',
                            }}
                          >
                            TO
                          </span>

                          {/* End Time Card */}
                          <div
                            className={`w-40 h-10 px-3 py-2 bg-white rounded-[5px] flex items-center justify-between ${
                              !schedule.enabled ? 'opacity-40 pointer-events-none' : ''
                            }`}
                            style={{
                              boxShadow: '0px 0px 4px rgba(150, 150, 150, 0.25)',
                            }}
                          >
                            <Clock size={16} className="text-[#0E3F39]" />
                            <select
                              value={schedule.close || '05:00 PM'}
                              disabled={!schedule.enabled}
                              onChange={(e) => updateDayHours(day.id, 'close', e.target.value)}
                              className="text-xs font-medium text-[#0E3F39] bg-transparent focus:outline-none cursor-pointer"
                            >
                              {TIME_OPTIONS.map((time) => (
                                <option key={time} value={time}>
                                  {time}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                      {dayErr && (
                        <p className="text-[11px] text-rose-600 font-medium">{dayErr}</p>
                      )}
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: CANCELLATION & NO-SHOW (Figma 1628:22629) */}
          {/* ========================================================================= */}
          {activeSubTab === 'cancel' && (
            <div className="w-full flex flex-col gap-[15px] animate-fadeIn">
              {/* Card 1: Policies & Thresholds (1631:23004) */}
              <div
                className="w-full bg-white rounded-[10px] p-[20px] flex flex-col"
                style={{ boxShadow: '0px 3px 5px rgba(36, 95, 89, 0.03)' }}
              >
                {/* 1. Cancellation Lock Window */}
                <div className="w-full py-[12px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/10">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[#102f2e] text-[14px] font-medium leading-[20px]">
                      Cancellation Lock Window
                    </span>
                    <span className="text-[#7d9290] text-[12px] font-normal leading-[16px] pt-[2px]">
                      Hours before appointment when cancel triggers a warning.
                    </span>
                  </div>
                  <NumberStepper
                    value={cancellationLockWindow}
                    onChange={setCancellationLockWindow}
                    min={0}
                    max={168}
                    unit="hours"
                    ariaLabel="Cancellation Lock Window"
                  />
                </div>

                {/* 2. No-Show Grace Period */}
                <div className="w-full py-[12px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/10">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[#102f2e] text-[14px] font-medium leading-[20px]">
                      No-Show Grace Period
                    </span>
                    <span className="text-[#7d9290] text-[12px] font-normal leading-[16px] pt-[2px]">
                      Minutes after appointment start before auto-flagging as no-show.
                    </span>
                  </div>
                  <NumberStepper
                    value={noShowGracePeriod}
                    onChange={setNoShowGracePeriod}
                    min={0}
                    max={120}
                    unit="minutes"
                    ariaLabel="No-Show Grace Period"
                  />
                </div>

                {/* 3. Auto-Flag No-shows */}
                <div className="w-full py-[12px] flex items-center justify-between gap-4 border-b border-black/10">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[#102f2e] text-[14px] font-medium leading-[20px]">
                      Auto-Flag No-shows
                    </span>
                    <span className="text-[#7d9290] text-[12px] font-normal leading-[16px] pt-[2px]">
                      Automatically mark patients as no-show after grace period.
                    </span>
                  </div>
                  <FigmaToggle
                    checked={autoFlagNoShow}
                    onChange={setAutoFlagNoShow}
                    ariaLabel="Auto-Flag No-shows"
                  />
                </div>

                {/* 4. Repeat No-show Threshold */}
                <div className="w-full py-[12px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/10">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[#102f2e] text-[14px] font-medium leading-[20px]">
                      Repeat No-show Threshold
                    </span>
                    <span className="text-[#7d9290] text-[12px] font-normal leading-[16px] pt-[2px]">
                      Flag patient record after this many no-shows.
                    </span>
                  </div>
                  <NumberStepper
                    value={repeatNoShowThreshold}
                    onChange={setRepeatNoShowThreshold}
                    min={1}
                    max={10}
                    unit="occurrences"
                    ariaLabel="Repeat No-show Threshold"
                  />
                </div>

                {/* 5. Auto-Confirm Appointments */}
                <div className="w-full pt-[16px] pb-[4px] flex items-center justify-between gap-4">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[#102f2e] text-[14px] font-medium leading-[20px]">
                      Auto-Confirm Appointments
                    </span>
                    <span className="text-[#7d9290] text-[12px] font-normal leading-[16px] pt-[2px]">
                      Bookings are instantly confirmed without staff approval.
                    </span>
                  </div>
                  <FigmaToggle
                    checked={autoConfirm}
                    onChange={setAutoConfirm}
                    ariaLabel="Auto-Confirm Appointments"
                  />
                </div>
              </div>

              {/* Card 2: Late Arrival Behavior (1631:23050) */}
              <div
                className="w-full bg-white rounded-[14px] p-[20px] flex flex-col gap-[12px]"
                style={{ boxShadow: '0px 3px 5px rgba(36, 95, 89, 0.03)' }}
              >
                <h3 className="text-[#315451] text-[14px] font-bold leading-[20px]">
                  Late Arrival Behavior
                </h3>

                <div className="flex flex-col gap-[12px]" role="radiogroup" aria-label="Late Arrival Behavior">
                  {LATE_ARRIVAL_OPTIONS.map((option) => {
                    const isSelected = lateArrivalBehavior === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setLateArrivalBehavior(option.value)}
                        className={`w-full rounded-[10px] p-[12px] flex items-start gap-[12px] text-left transition-colors cursor-pointer border-[1.333px] ${
                          isSelected
                            ? 'bg-[#e8f5f3] border-[#1a8a7a]'
                            : 'bg-white border-[#e5e7eb] hover:border-[#b9d3d0]'
                        }`}
                      >
                        <span className="pt-[2px] shrink-0">
                          {isSelected ? (
                            <span className="size-[16px] rounded-full border-[1.333px] border-[#009689] flex items-center justify-center">
                              <span className="size-[8px] rounded-full bg-[#1a8a7a]" />
                            </span>
                          ) : (
                            <span className="block size-[16px] rounded-full border-[1.333px] border-[#d1d5dc]" />
                          )}
                        </span>
                        <span className="flex flex-col min-w-0">
                          <span className="text-[#102f2e] text-[14px] font-medium leading-[20px]">
                            {option.title}
                          </span>
                          <span className="text-[#7d9290] text-[12px] font-medium leading-[16px] pt-[2px]">
                            {option.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 5: SERVICES & PRICING (Figma 1632:24013) */}
          {/* ========================================================================= */}
          {activeSubTab === 'services' && (() => {
            const categoryOptions = [
              'All',
              ...Array.from(
                new Set(services.map((s) => s.category || 'General Dentistry'))
              ),
            ];
            const filteredServices =
              selectedCategoryFilter === 'All'
                ? services
                : services.filter(
                    (s) => (s.category || 'General Dentistry') === selectedCategoryFilter
                  );

            return (
              <div className="w-full flex flex-col gap-[12px] animate-fadeIn">
                {serviceError && (
                  <div className="px-4 py-2.5 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-700 text-[12px] font-semibold">
                    {serviceError}
                  </div>
                )}
                {showAddForm && (
                  <form
                    onSubmit={handleAddService}
                    className="w-full bg-white rounded-[10px] p-4 border border-[#dfeae8] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                    style={{ boxShadow: '0px 3px 5px rgba(36, 95, 89, 0.03)' }}
                  >
                    <input
                      type="text"
                      value={newServiceName}
                      onChange={(e) => setNewServiceName(e.target.value)}
                      placeholder="Service name (e.g. Tooth Extraction)"
                      required
                      className="flex-1 min-h-[38px] px-3 bg-[#fbfdfd] border border-[#dbe8e6] rounded-[8px] text-[13px] text-[#1e2939] focus:outline-none focus:border-[#1a8a7a]"
                    />
                    <select
                      value={newServiceCategory}
                      onChange={(e) => setNewServiceCategory(e.target.value)}
                      className="sm:w-40 min-h-[38px] px-3 bg-[#fbfdfd] border border-[#dbe8e6] rounded-[8px] text-[13px] text-[#1e2939] focus:outline-none focus:border-[#1a8a7a]"
                    >
                      {SERVICE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="5"
                      max="480"
                      step="5"
                      value={newServiceDuration}
                      onChange={(e) => setNewServiceDuration(e.target.value)}
                      placeholder="Mins"
                      required
                      className="sm:w-24 min-h-[38px] px-3 bg-[#fbfdfd] border border-[#dbe8e6] rounded-[8px] text-[13px] text-[#1e2939] focus:outline-none focus:border-[#1a8a7a]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={newServicePrice}
                      onChange={(e) => setNewServicePrice(e.target.value)}
                      placeholder="Price (₱)"
                      required
                      className="sm:w-28 min-h-[38px] px-3 bg-[#fbfdfd] border border-[#dbe8e6] rounded-[8px] text-[13px] text-[#1e2939] focus:outline-none focus:border-[#1a8a7a]"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="submit"
                        disabled={isAddingService}
                        className="px-4 h-[38px] bg-[#1a8a7a] hover:bg-[#147063] text-white text-[13px] font-semibold rounded-[8px] cursor-pointer disabled:opacity-50"
                      >
                        {isAddingService ? 'Adding...' : 'Add'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddForm(false)}
                        className="px-3 h-[38px] bg-white border border-[#d6e6e4] hover:bg-[#f3f8f7] text-[#3f6562] text-[13px] font-semibold rounded-[8px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                <div
                  className="w-full bg-white rounded-[10px] overflow-visible"
                  style={{ boxShadow: '0px 3px 5px rgba(36, 95, 89, 0.03)' }}
                >
                  <div className="overflow-x-auto rounded-[10px]">
                    <table className="w-full min-w-[780px] table-fixed border-collapse text-left">
                      <thead>
                        <tr className="h-[54px] bg-white border-b border-black/5">
                          <th className="px-[11px] py-[10px] text-[#7d9290] text-[14px] font-semibold leading-[20px]">
                            Service
                          </th>
                          <th className="px-[11px] py-[10px] text-[#7d9290] text-[14px] font-semibold leading-[20px] relative">
                            <button
                              type="button"
                              onClick={() => setShowCategoryMenu((prev) => !prev)}
                              className="inline-flex items-center gap-[10px] text-[#7d9290] hover:text-[#102f2e] cursor-pointer transition-colors"
                            >
                              <span>
                                {selectedCategoryFilter === 'All'
                                  ? 'Category'
                                  : `Category: ${selectedCategoryFilter}`}
                              </span>
                              <img
                                src={assets.figmaSettingsCategoryChevron}
                                alt=""
                                width={16}
                                height={15}
                                className={`shrink-0 transition-transform ${showCategoryMenu ? 'rotate-180' : ''}`}
                              />
                            </button>
                            {showCategoryMenu && (
                              <div className="absolute left-2 top-[48px] z-30 min-w-[170px] bg-white border border-[#dfeae8] rounded-[10px] shadow-lg py-1">
                                {categoryOptions.map((cat) => (
                                  <button
                                    key={cat}
                                    type="button"
                                    onClick={() => {
                                      setSelectedCategoryFilter(cat);
                                      setShowCategoryMenu(false);
                                    }}
                                    className={`w-full text-left px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                                      selectedCategoryFilter === cat
                                        ? 'bg-[#e8f5f3] text-[#102f2e] font-semibold'
                                        : 'text-[#5b7775] hover:bg-[#f3f8f7]'
                                    }`}
                                  >
                                    {cat}
                                  </button>
                                ))}
                              </div>
                            )}
                          </th>
                          <th className="px-[11px] py-[10px] text-[#7d9290] text-[14px] font-semibold leading-[20px]">
                            Duration
                          </th>
                          <th className="px-[11px] py-[10px] text-[#7d9290] text-[14px] font-semibold leading-[20px]">
                            Price (₱)
                          </th>
                          <th className="px-[11px] py-[10px] text-[#7d9290] text-[14px] font-semibold leading-[20px]">
                            Active
                          </th>
                          <th className="px-[11px] py-[10px] text-[#7d9290] text-[14px] font-semibold leading-[20px] text-center">
                            Action
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredServices.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 px-4 text-center text-[#7d9290] text-[14px]">
                              No treatment services found. Click &quot;+ Add service&quot; below to add one.
                            </td>
                          </tr>
                        ) : (
                          filteredServices.map((svc) => {
                            const isEditing = editingServiceId === svc.id;
                            const isActive = Boolean(svc.is_active ?? true);

                            return (
                              <tr key={svc.id} className="h-[50px] bg-white hover:bg-[#f9fcfb] transition-colors">
                                {/* Service */}
                                <td className="px-[11px] py-[10px]">
                                  {isEditing ? (
                                    <input
                                      type="text"
                                      value={editingServiceName}
                                      onChange={(e) => setEditingServiceName(e.target.value)}
                                      className="w-full px-2 py-1 bg-[#fbfdfd] border border-[#dbe8e6] rounded-[6px] text-[#1e2939] text-[13px] focus:outline-none focus:border-[#1a8a7a]"
                                    />
                                  ) : (
                                    <span className="block truncate text-[#1e2939] text-[14px] font-normal leading-[20px]">
                                      {svc.service_name}
                                    </span>
                                  )}
                                </td>

                                {/* Category */}
                                <td className="px-[11px] py-[10px]">
                                  {isEditing ? (
                                    <select
                                      value={editingServiceCategory}
                                      onChange={(e) => setEditingServiceCategory(e.target.value)}
                                      className="w-full px-2 py-1 bg-[#fbfdfd] border border-[#dbe8e6] rounded-[6px] text-[#1e2939] text-[13px] focus:outline-none focus:border-[#1a8a7a]"
                                    >
                                      {SERVICE_CATEGORIES.map((cat) => (
                                        <option key={cat} value={cat}>
                                          {cat}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span className="block truncate text-[#b5c5b9] text-[14px] font-medium leading-[20px]">
                                      {svc.category || 'General Dentistry'}
                                    </span>
                                  )}
                                </td>

                                {/* Duration */}
                                <td className="px-[11px] py-[10px]">
                                  {isEditing ? (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        min="5"
                                        max="480"
                                        step="5"
                                        value={editingServiceDuration}
                                        onChange={(e) => setEditingServiceDuration(e.target.value)}
                                        className="w-16 px-2 py-1 bg-[#fbfdfd] border border-[#dbe8e6] rounded-[6px] text-[#1e2939] text-[13px] focus:outline-none focus:border-[#1a8a7a]"
                                      />
                                      <span className="text-[#7d9290] text-[12px]">mins.</span>
                                    </div>
                                  ) : (
                                    <span className="text-[#1e2939] text-[14px] font-normal leading-[20px]">
                                      {svc.duration_minutes ?? 30} mins.
                                    </span>
                                  )}
                                </td>

                                {/* Price */}
                                <td className="px-[11px] py-[10px]">
                                  {isEditing ? (
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={editingServicePrice}
                                      onChange={(e) => setEditingServicePrice(e.target.value)}
                                      className="w-24 px-2 py-1 bg-[#fbfdfd] border border-[#dbe8e6] rounded-[6px] text-[#1e2939] text-[13px] focus:outline-none focus:border-[#1a8a7a]"
                                    />
                                  ) : (
                                    <span className="text-[#1e2939] text-[14px] font-normal leading-[20px]">
                                      ₱{parseFloat(svc.price).toLocaleString()}
                                    </span>
                                  )}
                                </td>

                                {/* Active Toggle */}
                                <td className="px-[11px] py-[10px]">
                                  <FigmaToggle
                                    checked={isActive}
                                    onChange={() => handleToggleServiceActive(svc.id)}
                                    ariaLabel={`Toggle ${svc.service_name} active`}
                                  />
                                </td>

                                {/* Action */}
                                <td className="px-[11px] py-[10px] text-center">
                                  {isEditing ? (
                                    <div className="inline-flex items-center justify-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isUpdatingService}
                                        onClick={() => saveInlineEdit(svc)}
                                        className="p-1 rounded bg-emerald-100 text-emerald-700 hover:bg-emerald-200 cursor-pointer disabled:opacity-50"
                                        title="Save"
                                      >
                                        <Check size={14} weight="bold" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingServiceId(null)}
                                        className="p-1 rounded bg-slate-200 text-slate-600 hover:bg-slate-300 cursor-pointer"
                                        title="Cancel"
                                      >
                                        <X size={14} weight="bold" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeletingServiceId(svc.id)}
                                        className="p-1 rounded text-rose-500 hover:bg-rose-50 cursor-pointer"
                                        title="Remove"
                                      >
                                        <Trash size={14} />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => startEditing(svc)}
                                      className="size-[25px] rounded-[4px] hover:bg-[#f3f8f7] inline-flex items-center justify-center transition-colors cursor-pointer"
                                      title="Edit service"
                                      aria-label={`Edit ${svc.service_name}`}
                                    >
                                      <img
                                        src={assets.figmaSettingsEditPencil}
                                        alt=""
                                        width={13}
                                        height={13}
                                        className="shrink-0"
                                      />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

      {/* ========================================================================= */}
      {/* UNIVERSAL BOTTOM ACTION BAR (Shown on tabs 2-5; General Info has card footer) */}
      {/* ========================================================================= */}
      {activeSubTab !== 'general' && (
        <div className="w-full px-[16px] pt-[12px] pb-[12px] border-t border-[#edf2f1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[#95a4a2] text-[10px] font-medium uppercase leading-[16px]">
              {lastModifiedLabel}
            </span>
            {activeSubTab === 'services' && (
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[#17918c] hover:text-[#102f2e] text-[12px] font-semibold transition-colors cursor-pointer"
              >
                <Plus size={13} weight="bold" />
                <span>Add service</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-[6px]">
            <button
              type="button"
              onClick={handleDiscardChanges}
              className="bg-white border border-[#d6e6e4] hover:bg-[#f3f8f7] h-[40px] min-h-[36px] px-[15px] rounded-[10px] text-[#3f6562] text-[14px] font-bold leading-[20px] transition-colors cursor-pointer flex justify-center items-center"
            >
              Discard changes
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              style={SAVE_BUTTON_STYLE}
              className="border border-[#218f8a] h-[40px] px-[15px] rounded-[10px] text-white text-[14px] font-bold leading-[20px] transition-all hover:brightness-105 active:scale-[0.99] inline-flex justify-center items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saveSuccess ? (
                <>
                  <CheckCircle size={15} weight="bold" />
                  <span>Saved!</span>
                </>
              ) : (
                <span>{isSaving ? 'Saving...' : 'Save changes'}</span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Hidden File Input for Logo */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleLogoUpload}
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
      />

      {/* Delete Service Confirmation Modal */}
      <ConfirmModal
        isOpen={deletingServiceId !== null}
        title="Remove Treatment"
        message="Are you sure you want to remove this treatment from the clinic catalog?"
        confirmText="Remove"
        cancelText="Cancel"
        type="danger"
        onConfirm={async () => {
          const id = deletingServiceId;
          setDeletingServiceId(null);
          try {
            await deleteService(id);
            showToast('Treatment removed.', 'info');
            await fetchServicesList();
          } catch (err) {
            showToast('Error removing treatment: ' + err.message, 'error');
          }
        }}
        onCancel={() => setDeletingServiceId(null)}
      />

    </div>
  );
}
