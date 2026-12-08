import { useState, useEffect, useMemo, useRef } from 'react';
import { getMe, updateProfile, changePassword } from '../../api';
import { useNotifications } from '../../context/NotificationContext';
import { normalizeRoleKey } from '../../utils/permissions';
import { profileSchema, validateWithSchema, validateImageFile } from '../../validation/schemas';
import { noCopyPasteProps } from '../../utils/clipboardGuard';
import { Eye, EyeSlash, LockSimple } from '@phosphor-icons/react';

import figmaPermCheck from '../../assets/dashboard/clinic-owner/figma-perm-check.svg';
import figmaProfileCamera from '../../assets/dashboard/clinic-owner/figma-profile-camera.svg';
import figmaProfileEmail from '../../assets/dashboard/clinic-owner/figma-profile-email.svg';
import figmaProfilePhone from '../../assets/dashboard/clinic-owner/figma-profile-phone.svg';
import figmaProfileCalendar from '../../assets/dashboard/clinic-owner/figma-profile-calendar.svg';
import figmaProfileStaff from '../../assets/dashboard/clinic-owner/figma-profile-staff.svg';
import figmaProfilePlan from '../../assets/dashboard/clinic-owner/figma-profile-plan.svg';

const ROLE_ACCESS_ITEMS = {
  owner: [
    'Full clinic access',
    'Manage staff & roles',
    'View financial reports',
    'Manage subscription',
    'Clinic settings',
    'Patient records',
  ],
  admin: [
    'Clinic operations & scheduling',
    'Manage staff & roles',
    'View financial reports',
    'Patient records',
  ],
  dentist: [
    'Clinical workspace & EHR',
    'Schedule & appointments',
    'Treatment notes & prescriptions',
    'Patient records',
  ],
  assistant: [
    'Patient intake & queue',
    'Schedule calendar assistance',
    'Chairside support tasks',
    'Patient records',
  ],
};

const DEFAULT_ROLE_TITLES = {
  owner: 'Clinic Owner & Administrator',
  admin: 'Clinic Administrator',
  dentist: 'Dentist',
  assistant: 'Dental Assistant',
};

function getInitials(name = '') {
  const clean = String(name).replace(/^Dr\.\s*/i, '').trim();
  if (!clean) return 'AD';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ProfilePage({ user, clinic, onUserUpdate, onClinicUpdate }) {
  const { showToast } = useNotifications();
  const fileInputRef = useRef(null);

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState({});
  const [stats, setStats] = useState({
    member_since: user?.member_since || 'Jan 2024',
    staff_count: user?.stats?.staff_count ?? '—',
    plan_name: user?.stats?.plan_name || clinic?.subscription?.plan?.name || 'Growth',
  });

  const roleKey = useMemo(
    () => normalizeRoleKey(user?.role_display || user?.role),
    [user?.role_display, user?.role]
  );
  const isOwner = roleKey === 'owner' || String(user?.role || '').toLowerCase() === 'owner';

  const initialForm = useMemo(
    () => ({
      name: user?.name || '',
      job_title: user?.job_title || user?.permissions?.job_title || user?.role_display || DEFAULT_ROLE_TITLES[roleKey] || 'Clinic Staff',
      email: user?.email || '',
      phone: user?.phone || user?.permissions?.phone || '',
      avatar_url: user?.avatar_url || user?.permissions?.avatar_url || '',
      clinic_name: clinic?.clinic_name || '',
      city: clinic?.branding_settings?.city || '',
      clinic_phone: clinic?.contact_number || '',
      clinic_email: clinic?.email || '',
      website: clinic?.branding_settings?.website || '',
      address: clinic?.address || '',
    }),
    [user, clinic, roleKey]
  );

  const [draftForm, setDraftForm] = useState(initialForm);
  const form = isEditing ? draftForm : initialForm;

  const startEditing = () => {
    setDraftForm(initialForm);
    setIsEditing(true);
  };

  useEffect(() => {
    const controller = new AbortController();
    getMe({ signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted || !res) return;
        if (res.user?.stats) {
          setStats({
            member_since: res.user.stats.member_since || res.user.member_since || 'Jan 2024',
            staff_count: res.user.stats.staff_count ?? '—',
            plan_name: res.user.stats.plan_name || 'Starter',
          });
        }
        if (res.user && onUserUpdate) {
          onUserUpdate(res.user);
        }
        if (res.clinic && onClinicUpdate) {
          onClinicUpdate(res.clinic);
        }
      })
      .catch(() => {
        // Keep cached user/clinic values if background refresh fails
      });
    return () => {
      controller.abort();
    };
  }, [onUserUpdate, onClinicUpdate]);

  const handleFieldChange = (field, value) => {
    setDraftForm((prev) => ({ ...(isEditing ? prev : initialForm), [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const handleAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateImageFile(file, {
      maxSizeBytes: 1024 * 1024,
      allowedTypes: ['image/png', 'image/jpeg', 'image/webp'],
    });
    if (!check.valid) {
      showToast(check.error, 'warning');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      handleFieldChange('avatar_url', String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleCancel = () => {
    setDraftForm(initialForm);
    setFieldErrors({});
    setIsEditing(false);
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (!isEditing) return;
    setFieldErrors({});

    const normalizedWebsite = form.website.trim()
      ? /^https?:\/\//i.test(form.website.trim())
        ? form.website.trim()
        : `https://${form.website.trim()}`
      : '';

    const check = validateWithSchema(profileSchema, {
      name: form.name,
      email: form.email,
      phone: form.phone,
      website: isOwner ? normalizedWebsite : '',
      address: isOwner ? form.address : '',
    });

    const nextErrors = { ...(check.errors || {}) };
    if (isOwner) {
      if (form.clinic_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.clinic_email.trim())) {
        nextErrors.clinic_email = 'Please enter a valid clinic email address.';
      }
      if (form.clinic_phone.trim() && !/^[0-9+\-()\s]{7,25}$/.test(form.clinic_phone.trim())) {
        nextErrors.clinic_phone = 'Please enter a valid clinic phone number.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      showToast(Object.values(nextErrors)[0] || 'Please fix the highlighted fields.', 'warning');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        job_title: form.job_title.trim(),
        phone: form.phone.trim(),
        avatar_url: form.avatar_url || null,
      };

      if (isOwner) {
        payload.clinic_name = form.clinic_name.trim();
        payload.city = form.city.trim();
        payload.clinic_phone = form.clinic_phone.trim();
        payload.clinic_email = form.clinic_email.trim();
        payload.website = form.website.trim();
        payload.address = form.address.trim();
      }

      const res = await updateProfile(payload);
      if (res.user && onUserUpdate) {
        onUserUpdate(res.user);
      }
      if (res.clinic && onClinicUpdate) {
        onClinicUpdate(res.clinic);
      }
      if (res.user?.stats) {
        setStats(res.user.stats);
      }
      setIsEditing(false);
      if (res.email_verification_pending) {
        const emailFailed = res.email_verification_sent === false;
        showToast(
          res.message || `Verification link sent to ${res.pending_email}. Please check your inbox to complete the email change.`,
          emailFailed ? 'warning' : 'info'
        );
      } else {
        showToast(res.message || 'Profile updated successfully.', 'success');
      }
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors);
      }
      showToast(err.message || 'Failed to update profile.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e?.preventDefault?.();
    if (isUpdatingPassword) return;

    const nextErrors = {};
    if (!currentPassword) {
      nextErrors.current_password = 'Enter your current password.';
    }
    if (!newPassword || newPassword.length < 8) {
      nextErrors.password = 'New password must be at least 8 characters.';
    } else if (currentPassword && newPassword === currentPassword) {
      nextErrors.password = 'New password must be different from current password.';
    }
    if (!confirmPassword) {
      nextErrors.password_confirmation = 'Please confirm your new password.';
    } else if (newPassword !== confirmPassword) {
      nextErrors.password_confirmation = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setPasswordErrors(nextErrors);
      showToast(Object.values(nextErrors)[0], 'warning');
      return;
    }

    setPasswordErrors({});
    setIsUpdatingPassword(true);
    try {
      const res = await changePassword({
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswords(false);
      setIsChangingPassword(false);
      showToast(res.message || 'Password updated successfully.', 'success');
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setPasswordErrors(err.fieldErrors);
      } else {
        setPasswordErrors({ general: err.message || 'Failed to update password.' });
      }
      showToast(err.message || 'Failed to update password.', 'error');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const accessItems = ROLE_ACCESS_ITEMS[roleKey] || ROLE_ACCESS_ITEMS.owner;
  const initials = getInitials(form.name || user?.name);
  const isAccountActive = user?.is_active !== false;

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[#f3f8f7] p-4 sm:px-[20px] sm:py-[15px] gap-[15px] overflow-x-hidden"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* ── Top Action Row (View Mode: Edit Profile | Edit Mode: Cancel + Save Changes) ── */}
      <div className="flex items-center justify-end py-[5px] w-full gap-[9px]">
        {!isEditing ? (
          <button
            type="button"
            onClick={startEditing}
            className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[15px] flex items-center justify-center text-[#3f6562] text-[14px] font-bold leading-[20px] hover:bg-[#f7faf9] transition-colors cursor-pointer select-none"
          >
            Edit Profile
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleCancel}
              className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[15px] flex items-center justify-center text-[#3f6562] text-[14px] font-bold leading-[20px] hover:bg-[#f7faf9] transition-colors cursor-pointer select-none disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="border border-[#218f8a] rounded-[10px] h-[40px] px-[15px] flex items-center justify-center text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_0px_rgba(36,140,135,0.18)] hover:opacity-95 transition-all cursor-pointer select-none disabled:opacity-60"
              style={{
                backgroundImage: 'linear-gradient(165.56deg, rgb(18, 82, 79) 0%, rgb(3, 168, 162) 100%)',
              }}
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        )}
      </div>

      {/* ── Main Two-Column Grid (Figma 1650:22248 / 1715:22636) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-[14px] items-start w-full">
        {/* ── Left Sidebar Column ── */}
        <div className="flex flex-col gap-[14px] w-full">
          {/* Account Card */}
          <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] overflow-hidden flex flex-col">
            <div className="border-b border-[#e8f0ef] h-[45px] min-h-[45px] px-[17px] flex items-center">
              <span className="text-[#294c49] text-[11px] font-bold leading-[14px]">
                Account
              </span>
            </div>

            <div className="flex flex-col items-center pt-[22px] pb-[15px] px-[15px]">
              {/* Avatar Circle + Camera Badge */}
              <div className="relative size-[74px] rounded-full shrink-0 flex items-center justify-center"
                style={{
                  backgroundImage: 'linear-gradient(88.29deg, rgb(60, 172, 167) 0.23%, rgb(125, 210, 206) 99.3%)',
                }}
              >
                {form.avatar_url ? (
                  <img
                    src={form.avatar_url}
                    alt={form.name}
                    className="size-[74px] rounded-full object-cover"
                  />
                ) : (
                  <span className="text-white text-[16px] font-bold leading-[24px] text-center select-none">
                    {initials}
                  </span>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleAvatarUpload}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!isEditing) startEditing();
                    fileInputRef.current?.click();
                  }}
                  title="Upload profile photo"
                  className="absolute left-[48.25px] top-[48.83px] size-[26.25px] rounded-full bg-[#c5c5c5] hover:bg-[#9aa9a7] border-[1.33px] border-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <img src={figmaProfileCamera} alt="Change photo" className="size-[12px]" />
                </button>
              </div>

              {/* User Name & Title */}
              <h2 className="text-[#102f2e] text-[14px] font-semibold leading-[20px] text-center pt-[13px]">
                {form.name || user?.name || 'Alex Dela Cruz'}
              </h2>
              <p className="text-[#7d9290] text-[10px] font-normal leading-[16px] text-center pt-[4px] pb-[8px]">
                {form.job_title || DEFAULT_ROLE_TITLES[roleKey]}
              </p>

              {/* Status Pill */}
              <div className="py-[4px]">
                {isAccountActive ? (
                  <span className="bg-[#17db77] text-[#e3ffe6] text-[12px] font-medium leading-[16px] px-[10px] py-[2px] rounded-[30px] inline-block">
                    Active
                  </span>
                ) : (
                  <span className="bg-[#fff7f6] border border-[#f1d0cd] text-[#bd534d] text-[12px] font-medium leading-[16px] px-[10px] py-[2px] rounded-[30px] inline-block">
                    Deactivated
                  </span>
                )}
              </div>
            </div>

            {/* Contact Info Summary */}
            <div className="px-[20px] pb-[16px] flex flex-col gap-[8px]">
              <div className="flex items-center gap-[7px] min-w-0">
                <img src={figmaProfileEmail} alt="" className="size-[13px] shrink-0" />
                <span className="text-[#708a87] text-[10px] font-normal leading-[16px] truncate">
                  {form.email || '—'}
                </span>
              </div>
              <div className="flex items-center gap-[7px] min-w-0">
                <img src={figmaProfilePhone} alt="" className="size-[13px] shrink-0" />
                <span className="text-[#708a87] text-[10px] font-normal leading-[16px] truncate">
                  {form.phone || '—'}
                </span>
              </div>
            </div>

            {/* Password & Security Section inside Account Card */}
            <div className="border-t border-[#e8f0ef] px-[17px] py-[14px]">
              {!isChangingPassword ? (
                <div className="flex flex-col gap-[10px]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-[6px]">
                      <LockSimple size={13} weight="bold" className="text-[#1a8a7a] shrink-0" />
                      <span className="text-[#294c49] text-[12px] font-bold leading-[16px]">
                        Password
                      </span>
                    </div>
                    <span className="text-[#8ca09e] text-[11px] tracking-[2px] leading-none">
                      ••••••••
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPasswordErrors({});
                      setIsChangingPassword(true);
                    }}
                    className="w-full bg-[#f7faf9] hover:bg-[#eef6f5] border border-[#d6e6e4] rounded-[9px] h-[36px] px-[12px] flex items-center justify-center gap-[6px] text-[#315451] text-[12px] font-semibold leading-[16px] transition-colors cursor-pointer select-none"
                  >
                    <LockSimple size={13} weight="bold" className="text-[#1a8a7a]" />
                    <span>Change password</span>
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleChangePassword}
                  noValidate
                  className="flex flex-col gap-[10px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-[6px]">
                      <LockSimple size={13} weight="bold" className="text-[#1a8a7a] shrink-0" />
                      <span className="text-[#294c49] text-[12px] font-bold leading-[16px]">
                        Change password
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPasswords((prev) => !prev)}
                      className="flex items-center gap-1 text-[10.5px] font-semibold text-[#1a8a7a] hover:text-[#102f2e] transition-colors cursor-pointer"
                      aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                    >
                      {showPasswords ? (
                        <>
                          <Eye size={12} />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <EyeSlash size={12} />
                          <span>Show</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-col gap-[4px]">
                    <label className="text-[#7d9290] text-[10px] font-normal leading-[14px]">
                      Current password
                    </label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => {
                        setCurrentPassword(e.target.value);
                        if (passwordErrors.current_password || passwordErrors.general) {
                          setPasswordErrors((prev) => ({ ...prev, current_password: '', general: '' }));
                        }
                      }}
                      {...noCopyPasteProps}
                      maxLength={128}
                      placeholder="Enter current password"
                      className={`bg-[#fbfdfd] border min-h-[34px] px-[10px] rounded-[8px] text-[#315451] text-[12px] font-normal leading-[16px] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] transition-colors w-full ${
                        passwordErrors.current_password ? 'border-rose-400' : 'border-[#dbe8e6]'
                      }`}
                    />
                    {passwordErrors.current_password && (
                      <p className="text-[10px] text-rose-600 font-medium leading-[13px]">
                        {passwordErrors.current_password}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-[4px]">
                    <label className="text-[#7d9290] text-[10px] font-normal leading-[14px]">
                      New password
                    </label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (passwordErrors.password || passwordErrors.general) {
                          setPasswordErrors((prev) => ({ ...prev, password: '', general: '' }));
                        }
                      }}
                      {...noCopyPasteProps}
                      maxLength={128}
                      placeholder="At least 8 characters"
                      className={`bg-[#fbfdfd] border min-h-[34px] px-[10px] rounded-[8px] text-[#315451] text-[12px] font-normal leading-[16px] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] transition-colors w-full ${
                        passwordErrors.password ? 'border-rose-400' : 'border-[#dbe8e6]'
                      }`}
                    />
                    {passwordErrors.password && (
                      <p className="text-[10px] text-rose-600 font-medium leading-[13px]">
                        {passwordErrors.password}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-[4px]">
                    <label className="text-[#7d9290] text-[10px] font-normal leading-[14px]">
                      Confirm new password
                    </label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (passwordErrors.password_confirmation || passwordErrors.general) {
                          setPasswordErrors((prev) => ({ ...prev, password_confirmation: '', general: '' }));
                        }
                      }}
                      {...noCopyPasteProps}
                      maxLength={128}
                      placeholder="Re-enter new password"
                      className={`bg-[#fbfdfd] border min-h-[34px] px-[10px] rounded-[8px] text-[#315451] text-[12px] font-normal leading-[16px] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] transition-colors w-full ${
                        passwordErrors.password_confirmation ? 'border-rose-400' : 'border-[#dbe8e6]'
                      }`}
                    />
                    {passwordErrors.password_confirmation && (
                      <p className="text-[10px] text-rose-600 font-medium leading-[13px]">
                        {passwordErrors.password_confirmation}
                      </p>
                    )}
                  </div>

                  {passwordErrors.general && (
                    <p className="text-[10px] text-rose-600 font-medium leading-[13px]">
                      {passwordErrors.general}
                    </p>
                  )}

                  <div className="flex items-center gap-[7px] pt-[2px]">
                    <button
                      type="button"
                      disabled={isUpdatingPassword}
                      onClick={() => {
                        setCurrentPassword('');
                        setNewPassword('');
                        setConfirmPassword('');
                        setShowPasswords(false);
                        setPasswordErrors({});
                        setIsChangingPassword(false);
                      }}
                      className="flex-1 bg-white border border-[#d6e6e4] rounded-[8px] h-[34px] px-[10px] text-[#3f6562] text-[11.5px] font-bold hover:bg-[#f7faf9] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isUpdatingPassword || !currentPassword || !newPassword || !confirmPassword}
                      className="flex-1 border border-[#218f8a] rounded-[8px] h-[34px] px-[10px] text-white text-[11.5px] font-bold shadow-[0px_4px_8px_0px_rgba(36,140,135,0.16)] hover:opacity-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{
                        backgroundImage: 'linear-gradient(165.56deg, rgb(18, 82, 79) 0%, rgb(3, 168, 162) 100%)',
                      }}
                    >
                      {isUpdatingPassword ? 'Saving...' : 'Update'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Access & Permissions Card */}
          <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] overflow-hidden flex flex-col">
            <div className="border-b border-[#e8f0ef] h-[45px] min-h-[45px] px-[17px] flex items-center">
              <h3 className="text-[#294c49] text-[14px] font-bold leading-[20px]">
                Access &amp; permissions
              </h3>
            </div>
            <div className="p-[17px] flex flex-col gap-[9px]">
              {accessItems.map((perm) => (
                <div key={perm} className="flex items-center gap-[7px]">
                  <img src={figmaPermCheck} alt="" className="size-[12px] shrink-0" />
                  <span className="text-[#7d9290] text-[12px] font-normal leading-[16px]">
                    {perm}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Right Details Column ── */}
        <div className="flex flex-col gap-[14px] w-full">
          {/* Personal Information Card */}
          <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] overflow-hidden flex flex-col">
            <div className="border-b border-[#e8f0ef] h-[45px] min-h-[45px] px-[17px] flex items-center">
              <h3 className="text-[#102f2e] text-[14px] font-bold leading-[20px]">
                Personal information
              </h3>
            </div>

            <div className="p-[21px] grid grid-cols-1 sm:grid-cols-2 gap-x-[28px] gap-y-[19px]">
              <ProfileField
                label="Full name"
                value={form.name}
                isEditing={isEditing}
                onChange={(v) => handleFieldChange('name', v)}
                placeholder="Enter your full name"
                maxLength={150}
                error={fieldErrors.name}
              />
              <ProfileField
                label="Title / Position"
                value={form.job_title}
                isEditing={isEditing}
                onChange={(v) => handleFieldChange('job_title', v)}
                placeholder="e.g. Clinic Owner & Administrator"
                maxLength={100}
                error={fieldErrors.job_title}
              />
              <ProfileField
                label="Email address"
                type="email"
                value={form.email}
                isEditing={isEditing}
                onChange={(v) => handleFieldChange('email', v)}
                placeholder="name@clinic.com"
                maxLength={255}
                error={fieldErrors.email}
              />
              <ProfileField
                label="Phone number"
                type="tel"
                value={form.phone}
                isEditing={isEditing}
                onChange={(v) => handleFieldChange('phone', v)}
                placeholder="+63 917 000 0000"
                maxLength={25}
                error={fieldErrors.phone}
              />
            </div>
          </div>

          {/* Clinic Information Card */}
          <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] overflow-hidden flex flex-col">
            <div className="border-b border-[#e8f0ef] h-[45px] min-h-[45px] px-[17px] flex items-center justify-between gap-2">
              <h3 className="text-[#102f2e] text-[14px] font-bold leading-[20px]">
                Clinic information
              </h3>
              {isEditing && !isOwner && (
                <span className="text-[#7d9290] text-[11px] font-medium">
                  Managed by Clinic Owner
                </span>
              )}
            </div>

            <div className="p-[21px] grid grid-cols-1 sm:grid-cols-2 gap-x-[28px] gap-y-[19px]">
              <ProfileField
                label="Clinic name"
                value={form.clinic_name}
                isEditing={isEditing && isOwner}
                onChange={(v) => handleFieldChange('clinic_name', v)}
                placeholder="Clinic name"
                maxLength={150}
                error={fieldErrors.clinic_name}
              />
              <ProfileField
                label="City"
                value={form.city}
                isEditing={isEditing && isOwner}
                onChange={(v) => handleFieldChange('city', v)}
                placeholder="e.g. Pampanga"
                maxLength={100}
                error={fieldErrors.city}
              />
              <ProfileField
                label="Phone"
                type="tel"
                value={form.clinic_phone}
                isEditing={isEditing && isOwner}
                onChange={(v) => handleFieldChange('clinic_phone', v)}
                placeholder="+63 2 8123 4567"
                maxLength={25}
                error={fieldErrors.clinic_phone}
              />
              <ProfileField
                label="Email"
                type="email"
                value={form.clinic_email}
                isEditing={isEditing && isOwner}
                onChange={(v) => handleFieldChange('clinic_email', v)}
                placeholder="clinic@pivodental.com"
                maxLength={255}
                error={fieldErrors.clinic_email}
              />
              <ProfileField
                label="Website"
                value={form.website}
                isEditing={isEditing && isOwner}
                onChange={(v) => handleFieldChange('website', v)}
                placeholder="www.pivodent.com"
                maxLength={255}
                error={fieldErrors.website}
              />
              <ProfileField
                label="Address"
                value={form.address}
                isEditing={isEditing && isOwner}
                onChange={(v) => handleFieldChange('address', v)}
                placeholder="Clinic street address"
                maxLength={255}
                error={fieldErrors.address}
              />
            </div>
          </div>

          {/* Account Stats Card */}
          <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] overflow-hidden flex flex-col">
            <div className="border-b border-[#e8f0ef] h-[45px] min-h-[45px] px-[17px] flex items-center">
              <h3 className="text-[#102f2e] text-[14px] font-bold leading-[20px]">
                Account stats
              </h3>
            </div>

            <div className="p-[18px] grid grid-cols-1 sm:grid-cols-3 gap-[9px]">
              <div className="border border-[#dfe9e8] rounded-[10px] min-h-[90px] p-[12px] flex flex-col items-center justify-center">
                <div className="pb-[7px]">
                  <img src={figmaProfileCalendar} alt="" className="size-[18px]" />
                </div>
                <span className="text-[#294e4b] text-[11px] font-bold leading-[16.5px] text-center">
                  {stats.member_since}
                </span>
                <span className="text-[#91a3a0] text-[9px] font-normal leading-[12px] text-center pt-[3px]">
                  Member since
                </span>
              </div>

              <div className="border border-[#dfe9e8] rounded-[10px] min-h-[90px] p-[12px] flex flex-col items-center justify-center">
                <div className="pb-[7px]">
                  <img src={figmaProfileStaff} alt="" className="size-[18px]" />
                </div>
                <span className="text-[#294e4b] text-[11px] font-bold leading-[16.5px] text-center">
                  {stats.staff_count}
                </span>
                <span className="text-[#91a3a0] text-[9px] font-normal leading-[12px] text-center pt-[3px]">
                  Staff members
                </span>
              </div>

              <div className="border border-[#dfe9e8] rounded-[10px] min-h-[90px] p-[12px] flex flex-col items-center justify-center">
                <div className="pb-[7px]">
                  <img src={figmaProfilePlan} alt="" className="size-[18px]" />
                </div>
                <span className="text-[#294e4b] text-[11px] font-bold leading-[16.5px] text-center">
                  {stats.plan_name}
                </span>
                <span className="text-[#91a3a0] text-[9px] font-normal leading-[12px] text-center pt-[3px]">
                  Plan
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfileField({ label, value, isEditing, onChange, placeholder, type = 'text', maxLength, error }) {
  return (
    <div className="flex flex-col gap-[6px]">
      <label className="text-[#7d9290] text-[10px] font-normal leading-[16px]">
        {label}
      </label>
      {isEditing ? (
        <>
          <input
            type={type}
            maxLength={maxLength}
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={`bg-[#fbfdfd] border min-h-[39px] px-[11px] rounded-[9px] text-[#315451] text-[12px] font-normal leading-[16px] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] transition-colors w-full ${
              error ? 'border-rose-400' : 'border-[#dbe8e6]'
            }`}
          />
          {error && (
            <p className="text-[11px] text-rose-600 font-medium">{error}</p>
          )}
        </>
      ) : (
        <p className="text-[#315451] text-[12px] font-medium leading-[16px] pt-[2px] min-h-[19px]">
          {value || '—'}
        </p>
      )}
    </div>
  );
}
