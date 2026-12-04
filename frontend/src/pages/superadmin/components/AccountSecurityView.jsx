import { useMemo, useState } from 'react';
import superadminAssets from '../../../assets/superadmin';

function evaluatePasswordStrength(pwd) {
  const hasLength = pwd.length >= 12;
  const hasCase = /[a-z]/.test(pwd) && /[A-Z]/.test(pwd);
  const hasNumber = /\d/.test(pwd);
  const hasSpecial = /[^A-Za-z0-9]/.test(pwd);
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (hasLength) score += 1;
  if (hasCase) score += 1;
  if (hasNumber || hasSpecial) score += 1;
  return { hasLength, hasCase, hasNumber, score: Math.min(4, score) };
}

function formatSessionDate(iso) {
  if (!iso) return 'Active now';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Active now';
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function SectionHeading({ number, title, subtitle }) {
  return (
    <div className="flex items-start gap-[12px]">
      <div className="bg-[#e0f4f2] rounded-[8px] size-[28px] flex items-center justify-center shrink-0">
        <span className="text-[#16817b] text-[11px] font-bold leading-none">{number}</span>
      </div>
      <div className="flex flex-col items-start">
        <h3 className="text-[#104645] text-[15px] font-semibold leading-[22px]">{title}</h3>
        <p className="pt-[2px] text-[#7d9290] text-[12px] font-normal leading-[16px]">
          {subtitle}
        </p>
      </div>
    </div>
  );
}

export default function AccountSecurityView({
  user,
  sessions = [],
  lastLoginAt,
  onSaveProfile,
  isSavingProfile,
  onChangePassword,
  isChangingPassword,
  passwordError,
  onRevokeSession,
  onRevokeAllSessions,
  onSignOut,
  superadmins = [],
  onCreateSuperadmin,
  isAddingAdmin,
  adminError,
  onDeleteSuperadmin,
  announcements = [],
  onSaveAnnouncement,
  isSavingAnn,
  annError,
  onToggleAnnouncement,
  onDeleteAnnouncement,
  deletingAnnId,
}) {
  const [draftName, setDraftName] = useState(null);
  const fullName = draftName !== null ? draftName : user?.name || '';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState('');

  // Add Superadmin state
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');

  // Announcement create/edit state
  const [editingAnnId, setEditingAnnId] = useState(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annType, setAnnType] = useState('info');

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);

  const strengthColor =
    strength.score <= 1
      ? '#c85b55'
      : strength.score === 2
      ? '#cf8b24'
      : strength.score === 3
      ? '#218f84'
      : '#1c9a68';

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    await onSaveProfile(fullName.trim());
    setDraftName(null);
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    if (newPassword.length < 8) {
      setLocalError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('New password and confirmation do not match.');
      return;
    }
    const ok = await onChangePassword(currentPassword, newPassword, confirmPassword);
    if (ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  const displaySessions =
    sessions.length > 0
      ? sessions
      : [
          {
            id: 'current',
            name: 'Current Browser Session',
            is_current: true,
            last_used_at: null,
            ip: 'Local device',
          },
        ];

  const activeError = localError || passwordError;

  return (
    <div className="w-full p-[20px]">
      <div className="bg-white border border-[#dce8e6] rounded-[16px] shadow-[0px_3px_10px_rgba(36,95,89,0.03)] overflow-hidden w-full">
        {/* 01 Account */}
        <form
          onSubmit={handleProfileSubmit}
          className="border-b border-[#e8f0ef] px-[24px] py-[22px] flex flex-col"
        >
          <SectionHeading
            number="01"
            title="Account"
            subtitle="Your administrator identity and sign-in email."
          />

          <div className="pt-[16px] grid grid-cols-1 md:grid-cols-2 gap-[12px]">
            <label className="flex flex-col gap-[5px]">
              <span className="text-[#617b78] text-[12px] font-medium leading-[16px]">
                Full name
              </span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setDraftName(e.target.value)}
                required
                className="bg-white border border-[#dce8e6] rounded-[9px] h-[40px] px-[12px] text-[#104645] text-[14px] leading-[20px] focus:outline-none focus:border-[#218f84]"
              />
            </label>

            <label className="flex flex-col gap-[5px]">
              <span className="text-[#617b78] text-[12px] font-medium leading-[16px]">
                Email address
              </span>
              <input
                type="email"
                value={user?.email || ''}
                readOnly
                disabled
                className="bg-[#f4f8f7] border border-[#dce8e6] rounded-[9px] h-[40px] px-[12px] text-[#839693] text-[14px] leading-[20px] cursor-not-allowed"
              />
            </label>
          </div>

          <div className="pt-[16px] flex flex-wrap items-center justify-between gap-3">
            <span className="text-[#7d9290] text-[12px] font-normal leading-[16px]">
              Email is managed by the platform identity provider.
            </span>
            <button
              type="submit"
              disabled={isSavingProfile}
              className="bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border border-[#218f8a] rounded-[10px] h-[40px] px-[16px] text-white text-[13px] font-bold leading-[20px] shadow-[0px_6px_8px_rgba(36,140,135,0.18)] cursor-pointer hover:brightness-110 transition-all disabled:opacity-60"
            >
              {isSavingProfile ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>

        {/* 02 Security */}
        <div className="border-b border-[#e8f0ef] px-[24px] py-[22px] flex flex-col">
          <SectionHeading
            number="02"
            title="Security"
            subtitle="Use a strong password to protect your platform administrator account."
          />

          <form
            onSubmit={handlePasswordSubmit}
            className="mt-[16px] bg-[#fafcfb] border border-[#dfeae8] rounded-[12px] p-[16px] flex flex-col"
          >
            <h4 className="text-[#315451] text-[12px] font-semibold leading-[16px]">
              Change password
            </h4>

            {activeError && (
              <div className="mt-3 px-3 py-2 rounded-[8px] bg-[#fde9e7] text-[#b44f49] text-[12px] font-medium">
                {activeError}
              </div>
            )}

            <label className="pt-[12px] flex flex-col gap-[5px]">
              <span className="text-[#617b78] text-[12px] font-medium leading-[16px]">
                Current password
              </span>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                required
                className="bg-white border border-[#dce8e6] rounded-[9px] h-[40px] px-[12px] text-[#104645] placeholder:text-[#9aabaa] text-[14px] leading-[20px] focus:outline-none focus:border-[#218f84]"
              />
            </label>

            <div className="pt-[12px] grid grid-cols-1 md:grid-cols-2 gap-[12px]">
              <label className="flex flex-col gap-[5px]">
                <span className="text-[#617b78] text-[12px] font-medium leading-[16px]">
                  New password
                </span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 12 characters"
                  required
                  className="bg-white border border-[#dce8e6] rounded-[9px] h-[40px] px-[12px] text-[#104645] placeholder:text-[#9aabaa] text-[14px] leading-[20px] focus:outline-none focus:border-[#218f84]"
                />
              </label>

              <label className="flex flex-col gap-[5px]">
                <span className="text-[#617b78] text-[12px] font-medium leading-[16px]">
                  Confirm password
                </span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                  required
                  className="bg-white border border-[#dce8e6] rounded-[9px] h-[40px] px-[12px] text-[#104645] placeholder:text-[#9aabaa] text-[14px] leading-[20px] focus:outline-none focus:border-[#218f84]"
                />
              </label>
            </div>

            <div className="pt-[12px] flex items-center gap-[12px]">
              <div className="grid grid-cols-4 gap-[6px] flex-1">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-[4px] rounded-[4px] transition-colors"
                    style={{
                      backgroundColor:
                        newPassword.length > 0 && idx < strength.score
                          ? strengthColor
                          : '#dce7e5',
                    }}
                  />
                ))}
              </div>
              <span className="text-[#7b918e] text-[11px] font-medium leading-[16px] whitespace-nowrap">
                Password strength
              </span>
            </div>

            <div className="pt-[10px] pb-[14px] flex flex-wrap items-center gap-[18px] text-[#7d9290]">
              <div className="flex items-center gap-[6px]">
                <span className={`text-[10px] ${strength.hasLength ? 'text-[#1c9a68]' : ''}`}>
                  {strength.hasLength ? '●' : '○'}
                </span>
                <span className="text-[12px] leading-[16px]">12+ characters</span>
              </div>
              <div className="flex items-center gap-[6px]">
                <span className={`text-[10px] ${strength.hasCase ? 'text-[#1c9a68]' : ''}`}>
                  {strength.hasCase ? '●' : '○'}
                </span>
                <span className="text-[12px] leading-[16px]">Upper &amp; lower case</span>
              </div>
              <div className="flex items-center gap-[6px]">
                <span className={`text-[10px] ${strength.hasNumber ? 'text-[#1c9a68]' : ''}`}>
                  {strength.hasNumber ? '●' : '○'}
                </span>
                <span className="text-[12px] leading-[16px]">At least one number</span>
              </div>
            </div>

            <div className="flex justify-end w-full">
              <button
                type="submit"
                disabled={isChangingPassword}
                className="bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border border-[#218f8a] rounded-[10px] h-[40px] px-[16px] text-white text-[13px] font-bold leading-[20px] shadow-[0px_6px_8px_rgba(36,140,135,0.18)] cursor-pointer hover:brightness-110 transition-all disabled:opacity-60"
              >
                {isChangingPassword ? 'Updating...' : 'Update password'}
              </button>
            </div>
          </form>
        </div>

        {/* 03 Active sessions */}
        <div className="border-b border-[#e8f0ef] px-[24px] py-[22px] flex flex-col">
          <SectionHeading
            number="03"
            title="Active sessions"
            subtitle="Review and revoke devices signed into this account."
          />

          <div className="pt-[16px] flex items-center justify-between gap-3">
            <span className="text-[#7d9290] text-[12px] font-medium">
              {displaySessions.length} active {displaySessions.length === 1 ? 'session' : 'sessions'}
            </span>
            <button
              type="button"
              onClick={onRevokeAllSessions}
              className="bg-white border border-[#d6e6e4] rounded-[9px] h-[36px] px-[14px] text-[#416563] text-[12px] font-semibold cursor-pointer hover:bg-[#f6faf9] transition-colors"
            >
              Sign out all sessions
            </button>
          </div>

          <div className="pt-[10px]">
            <div className="border border-[#e0eae8] rounded-[11px] overflow-hidden">
              {displaySessions.map((session, idx) => (
                <div
                  key={session.id}
                  className={`flex items-center gap-[12px] px-[14px] py-[12px] ${
                    idx < displaySessions.length - 1 ? 'border-b border-[#eaf1f0]' : ''
                  }`}
                >
                  <div className="bg-[#e2f4f2] rounded-[9px] size-[34px] flex items-center justify-center shrink-0">
                    <img src={superadminAssets.sessionDevice} alt="" className="size-[16px] block" />
                  </div>
                  <div className="flex flex-col items-start flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[#104645] text-[13px] font-semibold leading-[18px]">
                        {session.name || 'Superadmin Web Session'}
                      </span>
                      {session.is_current && (
                        <span className="bg-[#e0f3e8] text-[#247859] text-[10px] font-bold px-[7px] py-[2px] rounded-full leading-none">
                          This device
                        </span>
                      )}
                    </div>
                    <span className="pt-[2px] text-[#7d9290] text-[12px] leading-[16px] truncate max-w-full">
                      {session.ip ? `${session.ip} · ` : ''}
                      {session.is_current
                        ? 'Active now'
                        : formatSessionDate(session.last_used_at || session.created_at)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      session.id === 'current' ? onSignOut() : onRevokeSession(session.id)
                    }
                    className="px-[8px] py-[5px] text-[#bd534d] text-[12px] font-semibold cursor-pointer hover:underline shrink-0"
                  >
                    Sign out
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 04 Last login */}
        <div className="border-b border-[#e8f0ef] px-[24px] py-[20px] flex flex-col">
          <SectionHeading
            number="04"
            title="Last login"
            subtitle="Most recent successful account access."
          />

          <div className="pt-[12px]">
            <div className="bg-[#f8fbfa] border border-[#dfe9e7] rounded-[11px] p-[14px] flex items-center gap-[12px]">
              <img src={superadminAssets.lastLoginIcon} alt="" className="size-[34px] shrink-0 block" />
              <div className="flex flex-col items-start">
                <span className="text-[#104645] text-[13px] font-semibold leading-[18px]">
                  {lastLoginAt ? formatSessionDate(lastLoginAt) : 'Active session'}
                </span>
                <span className="pt-[2px] text-[#7d9290] text-[12px] font-normal leading-[16px]">
                  {user?.email || 'Super Admin'} · PivoDent Platform Console
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 05 Superadmin Team */}
        <div className="border-b border-[#e8f0ef] px-[24px] py-[22px] flex flex-col">
          <SectionHeading
            number="05"
            title="Superadmin team"
            subtitle="Manage platform administrator accounts with superadmin portal access."
          />

          {adminError && (
            <div className="mt-3 px-3 py-2 rounded-[8px] bg-[#fde9e7] text-[#b44f49] text-[12px] font-medium">
              {adminError}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!onCreateSuperadmin) return;
              const ok = await onCreateSuperadmin({
                name: newAdminName.trim(),
                email: newAdminEmail.trim(),
                password: newAdminPassword,
              });
              if (ok) {
                setNewAdminName('');
                setNewAdminEmail('');
                setNewAdminPassword('');
              }
            }}
            className="mt-[14px] bg-[#fafcfb] border border-[#dfeae8] rounded-[12px] p-[16px] grid grid-cols-1 md:grid-cols-4 gap-[12px] items-end"
          >
            <label className="flex flex-col gap-[5px]">
              <span className="text-[#617b78] text-[12px] font-medium">Name</span>
              <input
                type="text"
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="Admin name"
                required
                className="bg-white border border-[#dce8e6] rounded-[9px] h-[40px] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
              />
            </label>
            <label className="flex flex-col gap-[5px]">
              <span className="text-[#617b78] text-[12px] font-medium">Email</span>
              <input
                type="email"
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="admin@pivodent.ph"
                required
                className="bg-white border border-[#dce8e6] rounded-[9px] h-[40px] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
              />
            </label>
            <label className="flex flex-col gap-[5px]">
              <span className="text-[#617b78] text-[12px] font-medium">Password</span>
              <input
                type="password"
                value={newAdminPassword}
                onChange={(e) => setNewAdminPassword(e.target.value)}
                placeholder="Min 8 characters"
                minLength={8}
                required
                className="bg-white border border-[#dce8e6] rounded-[9px] h-[40px] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
              />
            </label>
            <button
              type="submit"
              disabled={isAddingAdmin}
              className="bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border border-[#218f8a] rounded-[9px] h-[40px] px-[14px] text-white text-[13px] font-bold shadow-[0px_6px_8px_rgba(36,140,135,0.18)] cursor-pointer hover:brightness-110 disabled:opacity-60"
            >
              {isAddingAdmin ? 'Adding...' : 'Add admin'}
            </button>
          </form>

          <div className="mt-[12px] border border-[#e0eae8] rounded-[11px] overflow-hidden">
            {superadmins.length === 0 ? (
              <div className="p-[16px] text-[#7d9290] text-[13px] text-center">
                No superadmin accounts loaded.
              </div>
            ) : (
              superadmins.map((admin, idx) => {
                const isSelf = Number(admin.id) === Number(user?.id);
                return (
                  <div
                    key={admin.id}
                    className={`flex items-center justify-between gap-3 px-[14px] py-[12px] ${
                      idx < superadmins.length - 1 ? 'border-b border-[#eaf1f0]' : ''
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[#104645] text-[13px] font-semibold truncate">
                          {admin.name}
                        </span>
                        {isSelf && (
                          <span className="bg-[#e0f3e8] text-[#247859] text-[10px] font-bold px-[7px] py-[2px] rounded-full">
                            You
                          </span>
                        )}
                      </div>
                      <span className="text-[#7d9290] text-[12px] truncate">{admin.email}</span>
                    </div>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => onDeleteSuperadmin && onDeleteSuperadmin(admin)}
                        className="text-[#bd534d] text-[12px] font-semibold cursor-pointer hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 06 Platform Announcements */}
        <div className="border-b border-[#e8f0ef] px-[24px] py-[22px] flex flex-col">
          <SectionHeading
            number="06"
            title="Platform announcements"
            subtitle="Broadcast notices or maintenance banners to all clinic dashboards."
          />

          {annError && (
            <div className="mt-3 px-3 py-2 rounded-[8px] bg-[#fde9e7] text-[#b44f49] text-[12px] font-medium">
              {annError}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!onSaveAnnouncement) return;
              const ok = await onSaveAnnouncement({
                ...(editingAnnId ? { id: editingAnnId } : {}),
                title: annTitle.trim(),
                message: annMessage.trim(),
                type: annType,
                is_active: true,
              });
              if (ok) {
                setEditingAnnId(null);
                setAnnTitle('');
                setAnnMessage('');
                setAnnType('info');
              }
            }}
            className="mt-[14px] bg-[#fafcfb] border border-[#dfeae8] rounded-[12px] p-[16px] flex flex-col gap-[12px]"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-[12px]">
              <label className="flex flex-col gap-[5px] md:col-span-2">
                <span className="text-[#617b78] text-[12px] font-medium">Title</span>
                <input
                  type="text"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="e.g. Scheduled Maintenance Notice"
                  required
                  className="bg-white border border-[#dce8e6] rounded-[9px] h-[40px] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
                />
              </label>
              <label className="flex flex-col gap-[5px]">
                <span className="text-[#617b78] text-[12px] font-medium">Type</span>
                <select
                  value={annType}
                  onChange={(e) => setAnnType(e.target.value)}
                  className="bg-white border border-[#dce8e6] rounded-[9px] h-[40px] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </label>
            </div>
            <label className="flex flex-col gap-[5px]">
              <span className="text-[#617b78] text-[12px] font-medium">Message</span>
              <textarea
                rows={2}
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Write the message clinics will see in their dashboard..."
                required
                className="bg-white border border-[#dce8e6] rounded-[9px] p-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
              />
            </label>
            <div className="flex items-center justify-end gap-[8px]">
              {editingAnnId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAnnId(null);
                    setAnnTitle('');
                    setAnnMessage('');
                    setAnnType('info');
                  }}
                  className="bg-white border border-[#d6e6e4] rounded-[9px] h-[40px] px-[14px] text-[#3f6562] text-[13px] font-semibold cursor-pointer hover:bg-[#f6faf9]"
                >
                  Cancel edit
                </button>
              )}
              <button
                type="submit"
                disabled={isSavingAnn}
                className="bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border border-[#218f8a] rounded-[9px] h-[40px] px-[16px] text-white text-[13px] font-bold shadow-[0px_6px_8px_rgba(36,140,135,0.18)] cursor-pointer hover:brightness-110 disabled:opacity-60"
              >
                {isSavingAnn
                  ? 'Saving...'
                  : editingAnnId
                  ? 'Update announcement'
                  : 'Publish announcement'}
              </button>
            </div>
          </form>

          <div className="mt-[12px] border border-[#e0eae8] rounded-[11px] overflow-hidden">
            {announcements.length === 0 ? (
              <div className="p-[16px] text-[#7d9290] text-[13px] text-center">
                No platform announcements published yet.
              </div>
            ) : (
              announcements.map((ann, idx) => (
                <div
                  key={ann.id}
                  className={`flex flex-wrap items-center justify-between gap-3 px-[14px] py-[12px] ${
                    idx < announcements.length - 1 ? 'border-b border-[#eaf1f0]' : ''
                  }`}
                >
                  <div className="flex flex-col min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase px-[8px] py-[2px] rounded-full ${
                          ann.type === 'maintenance'
                            ? 'bg-[#fde9e7] text-[#b44f49]'
                            : ann.type === 'warning'
                            ? 'bg-[#fbedd8] text-[#a56e28]'
                            : 'bg-[#e0f4f2] text-[#16817b]'
                        }`}
                      >
                        {ann.type}
                      </span>
                      <span className="text-[#104645] text-[13px] font-semibold truncate">
                        {ann.title}
                      </span>
                    </div>
                    <p className="text-[#7d9290] text-[12px] pt-[3px]">{ann.message}</p>
                  </div>
                  <div className="flex items-center gap-[8px] shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAnnId(ann.id);
                        setAnnTitle(ann.title || '');
                        setAnnMessage(ann.message || '');
                        setAnnType(ann.type || 'info');
                      }}
                      className="px-[9px] py-[5px] rounded-[6px] border border-[#dce8e6] text-[#3f6562] text-[11px] font-semibold cursor-pointer hover:bg-[#f4f8f7]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleAnnouncement && onToggleAnnouncement(ann.id)}
                      className={`px-[9px] py-[5px] rounded-[6px] border text-[11px] font-semibold cursor-pointer ${
                        ann.is_active
                          ? 'bg-[#e1f5e9] border-[#b7e4ca] text-[#188c60]'
                          : 'bg-[#f4f8f7] border-[#dce8e6] text-[#7d9290]'
                      }`}
                    >
                      {ann.is_active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      disabled={deletingAnnId === ann.id}
                      onClick={() => onDeleteAnnouncement && onDeleteAnnouncement(ann.id)}
                      className="text-[#bd534d] text-[12px] font-semibold cursor-pointer hover:underline disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Access scope banner */}
        <div className="border-b border-[#e8f0ef] px-[24px] py-[18px]">
          <div className="bg-[#ebf8f6] border border-[#b9e0dc] rounded-[12px] p-[14px] flex items-start gap-[12px]">
            <img
              src={superadminAssets.accessScopeShield}
              alt=""
              className="size-[19px] shrink-0 block mt-0.5"
            />
            <div className="flex flex-col items-start">
              <span className="text-[#176f6b] text-[12px] font-bold leading-[16px]">
                Access scope
              </span>
              <p className="pt-[3px] text-[#527b77] text-[12px] font-normal leading-[17px]">
                This account overviews tenants and subscription tiers. It has no access to clinical or appointment data, and tenant data stays isolated.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#fafcfb] px-[24px] py-[16px] flex flex-col">
          <p className="text-[#7d9290] text-[11px] font-normal leading-[16px] text-center">
            Privacy notice · Personal data is handled in accordance with Republic Act No. 10173.
          </p>
        </div>
      </div>
    </div>
  );
}
