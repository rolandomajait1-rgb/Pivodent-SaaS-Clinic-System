import { useState, useEffect, useCallback, useMemo } from 'react';
import { getStaff, createStaff, updateStaff, deleteStaff } from '../../api';
import { useNotifications } from '../../context/NotificationContext';
import ConfirmModal from '../../components/ui/ConfirmModal';
import { staffSchema, validateWithSchema } from '../../validation/schemas';

// Downloaded Figma Assets
import figmaAddUserIcon from '../../assets/dashboard/clinic-owner/figma-add-user.svg';
import figmaTeamMembersIcon from '../../assets/dashboard/clinic-owner/figma-team-members.svg';
import figmaActiveAccountsIcon from '../../assets/dashboard/clinic-owner/figma-active-accounts.svg';
import figmaDeactivatedIcon from '../../assets/dashboard/clinic-owner/figma-deactivated-accounts.svg';
import figmaChevronDownRole from '../../assets/dashboard/clinic-owner/figma-chevron-down-role.svg';
import figmaPermCheck from '../../assets/dashboard/clinic-owner/figma-perm-check.svg';
import pivodentLogoImg from '../../assets/dashboard/clinic-owner/Pivodent 2.png';

const ROLE_OPTIONS = [
  'Owner/Administrator',
  'Admin',
  'Dental Assistant',
  'Dentist',
];

const ROLE_PERMISSIONS = {
  'Owner/Administrator': [
    'Full clinic access',
    'Access control',
    'Reports and settings',
    'Subscription management',
  ],
  Admin: [
    'Clinic operations & scheduling',
    'Patient record management',
    'Access control & staff management',
    'Reports & analytics',
  ],
  'Dental Assistant': [
    'Patient intake & queue management',
    'Schedule calendar assistance',
    'Patient record viewing',
    'Chairside support tasks',
  ],
  Dentist: [
    'Clinical workspace & patient records',
    'Schedule & appointment status',
    'Treatment notes & procedures',
    'Own patient consultations',
  ],
};

function getInitials(name) {
  if (!name) return 'ST';
  const clean = name.replace(/^Dr\.\s*/i, '').trim();
  const parts = clean.split(' ').filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function normalizeRoleLabel(role = '') {
  const r = String(role).toLowerCase();
  if (r.includes('owner')) return 'Owner/Administrator';
  if (r.includes('dentist') || r.includes('doctor')) return 'Dentist';
  if (r.includes('assistant') || r === 'staff') return 'Dental Assistant';
  if (r.includes('admin')) return 'Admin';
  return 'Admin';
}

export default function StaffUsers({ user, onUserUpdate }) {
  const { showToast } = useNotifications();

  const [staffList, setStaffList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Selected User Slide-over Drawer (Figma 1600:21395 / 1600:21960)
  const [selectedMember, setSelectedMember] = useState(null);
  const [isRoleMenuOpen, setIsRoleMenuOpen] = useState(false);
  const [isUpdatingMember, setIsUpdatingMember] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [isDeletingMember, setIsDeletingMember] = useState(false);

  // Robust current user resolution (prop or localStorage fallback)
  const activeUser = useMemo(() => {
    if (user && (user.role || user.role_display)) return user;
    try {
      const saved = localStorage.getItem('user');
      return saved ? JSON.parse(saved) : user;
    } catch {
      return user;
    }
  }, [user]);

  // True only if current logged-in user is a verified Clinic Owner
  const isOwnerUser = useMemo(() => {
    const rawRole = String(activeUser?.role || activeUser?.role_display || '').toLowerCase().trim();
    return rawRole === 'owner' || rawRole === 'clinic owner' || (rawRole.includes('owner') && !rawRole.includes('staff'));
  }, [activeUser]);

  // For non-owners (Admin, Dentist, Assistant), the Owner role is completely unavailable
  // and cannot be assigned, viewed, or selected in Add User or role edit menus
  const availableRoleOptions = useMemo(() => {
    if (isOwnerUser) {
      return ROLE_OPTIONS;
    }
    return ROLE_OPTIONS.filter((r) => !String(r).toLowerCase().includes('owner'));
  }, [isOwnerUser]);

  // Add Clinic User Modal (Figma 1608:20646)
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState(isOwnerUser ? 'Admin' : 'Dental Assistant');
  const [isAddRoleMenuOpen, setIsAddRoleMenuOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  // Safely open Add User modal with appropriate initial role
  const handleOpenAddModal = useCallback(() => {
    setNewName('');
    setNewEmail('');
    setNewRole(isOwnerUser ? 'Admin' : 'Dental Assistant');
    setIsAddRoleMenuOpen(false);
    setFormErrors({});
    setShowAddModal(true);
  }, [isOwnerUser]);

  // Invitation Sent Confirmation Modal (Figma 1611:20904)
  const [showInviteSuccessModal, setShowInviteSuccessModal] = useState(false);
  const [lastInviteUrl, setLastInviteUrl] = useState(null);

  const deduplicateStaff = useCallback((list) => {
    if (!Array.isArray(list)) return [];
    const seenEmails = new Set();
    const seenIds = new Set();
    return list.filter((member) => {
      const emailKey = String(member.email || '').trim().toLowerCase();
      if (member.id && seenIds.has(member.id)) return false;
      if (emailKey && seenEmails.has(emailKey)) return false;
      if (member.id) seenIds.add(member.id);
      if (emailKey) seenEmails.add(emailKey);
      return true;
    });
  }, []);

  const fetchStaffList = useCallback(async () => {
    try {
      const res = await getStaff();
      if (res && res.staff) {
        setStaffList(deduplicateStaff(res.staff));
      }
    } catch (err) {
      console.error('Error loading staff:', err);
    } finally {
      setIsLoading(false);
    }
  }, [deduplicateStaff]);

  useEffect(() => {
    let active = true;
    getStaff()
      .then((res) => {
        if (active && res && res.staff) {
          setStaffList(deduplicateStaff(res.staff));
        }
      })
      .catch((err) => {
        console.error('Error loading staff:', err);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [deduplicateStaff]);

  // KPI Counters
  const counts = useMemo(() => {
    const total = staffList.length;
    const active = staffList.filter((m) => m.is_active !== false).length;
    const deactivated = total - active;
    return { total, active, deactivated };
  }, [staffList]);

  const openMemberDrawer = (member) => {
    setSelectedMember(member);
    setIsRoleMenuOpen(false);
  };

  // Change Role inside Drawer (1600:22142)
  const handleChangeMemberRole = async (roleOption) => {
    if (!selectedMember) return;
    if (!isOwnerUser && String(roleOption).toLowerCase().includes('owner')) {
      showToast('Unauthorized: The Owner role is restricted and cannot be assigned by an Admin.', 'error');
      return;
    }
    if (!isOwnerUser && String(selectedMember.role_display || selectedMember.role || '').toLowerCase().includes('owner')) {
      showToast('Unauthorized: Administrators cannot modify the Clinic Owner account.', 'error');
      return;
    }

    setIsRoleMenuOpen(false);
    setIsUpdatingMember(true);

    try {
      await updateStaff(selectedMember.id, {
        name: selectedMember.name,
        email: selectedMember.email,
        role: roleOption,
        is_active: selectedMember.is_active !== false,
      });

      setStaffList((prev) =>
        prev.map((m) =>
          m.id === selectedMember.id
            ? { ...m, role: roleOption, role_display: roleOption }
            : m
        )
      );
      setSelectedMember((prev) =>
        prev ? { ...prev, role: roleOption, role_display: roleOption } : null
      );

      if (
        onUserUpdate &&
        user &&
        (user.id === selectedMember.id || user.email === selectedMember.email)
      ) {
        onUserUpdate({
          ...user,
          role: roleOption,
          role_display: roleOption,
        });
      }

      showToast(`Updated ${selectedMember.name}'s role to ${roleOption}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update user role.', 'error');
    } finally {
      setIsUpdatingMember(false);
    }
  };

  // Toggle Account Active / Deactivated inside Drawer (1600:21395 <-> 1600:21960)
  const handleToggleAccountStatus = async () => {
    if (!selectedMember) return;
    if (!isOwnerUser && String(selectedMember.role_display || selectedMember.role || '').toLowerCase().includes('owner')) {
      showToast('Unauthorized: Administrators cannot deactivate the Clinic Owner account.', 'error');
      return;
    }
    const nextIsActive = selectedMember.is_active === false;

    setIsUpdatingMember(true);
    try {
      await updateStaff(selectedMember.id, {
        name: selectedMember.name,
        email: selectedMember.email,
        role: selectedMember.role_display || selectedMember.role || 'Admin',
        is_active: nextIsActive,
      });

      setStaffList((prev) =>
        prev.map((m) =>
          m.id === selectedMember.id ? { ...m, is_active: nextIsActive } : m
        )
      );
      setSelectedMember((prev) =>
        prev ? { ...prev, is_active: nextIsActive } : null
      );

      showToast(
        nextIsActive
          ? `${selectedMember.name}'s account has been reactivated.`
          : `${selectedMember.name}'s account has been deactivated.`,
        nextIsActive ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err.message || 'Failed to update account access.', 'error');
    } finally {
      setIsUpdatingMember(false);
    }
  };

  // Permanently Remove Staff Member after Confirmation Modal
  const handleConfirmRemoveMember = async () => {
    if (!memberToRemove) return;
    const targetIsOwner = String(memberToRemove.role_display || memberToRemove.role || '').toLowerCase().includes('owner');
    const targetIsSelf = Boolean(
      (activeUser?.id && memberToRemove.id === activeUser?.id) ||
      (activeUser?.email && memberToRemove.email === activeUser?.email)
    );

    if (targetIsOwner) {
      setMemberToRemove(null);
      return showToast('Cannot remove the primary Clinic Owner account.', 'error');
    }
    if (targetIsSelf) {
      setMemberToRemove(null);
      return showToast('You cannot remove your own account.', 'error');
    }

    setIsDeletingMember(true);
    try {
      await deleteStaff(memberToRemove.id);
      setStaffList((prev) => prev.filter((m) => m.id !== memberToRemove.id));
      if (selectedMember?.id === memberToRemove.id) {
        setSelectedMember(null);
        setIsRoleMenuOpen(false);
      }
      showToast(`${memberToRemove.name} has been removed from the clinic.`, 'success');
      setMemberToRemove(null);
    } catch (err) {
      showToast(err.message || 'Failed to remove staff member.', 'error');
    } finally {
      setIsDeletingMember(false);
    }
  };

  // Send Invitation Submit (1608:20646 -> 1611:20904)
  const handleSendInvitation = async (e) => {
    e.preventDefault();
    setFormErrors({});

    const check = validateWithSchema(staffSchema, {
      name: newName,
      email: newEmail,
      role: newRole,
    });
    if (!check.success) {
      setFormErrors(check.errors);
      return showToast(Object.values(check.errors)[0] || 'Please enter valid user details.', 'warning');
    }
    if (!isOwnerUser && String(newRole).toLowerCase().includes('owner')) {
      return showToast('Unauthorized: The Owner role is restricted and cannot be created by an Admin.', 'error');
    }

    setIsSubmitting(true);
    try {
      const res = await createStaff({
        name: check.data.name,
        email: check.data.email.toLowerCase(),
        role: check.data.role,
      });

      setLastInviteUrl(res?.staff?.invite_url || null);
      setShowAddModal(false);
      setIsAddRoleMenuOpen(false);
      setNewName('');
      setNewEmail('');
      setFormErrors({});
      setNewRole(isOwnerUser ? 'Admin' : 'Dental Assistant');
      setShowInviteSuccessModal(true);
      await fetchStaffList();
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setFormErrors(err.fieldErrors);
      }
      showToast(err.message || 'Failed to send invitation.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSelectedMemberOwner = useMemo(() => {
    if (!selectedMember) return false;
    const r = String(selectedMember.role_display || selectedMember.role || '').toLowerCase();
    return r.includes('owner');
  }, [selectedMember]);

  const selectedRoleLabel = selectedMember
    ? normalizeRoleLabel(selectedMember.role_display || selectedMember.role)
    : (isOwnerUser ? 'Owner/Administrator' : 'Dental Assistant');

  const activePermissions = ROLE_PERMISSIONS[selectedRoleLabel] || ROLE_PERMISSIONS['Owner/Administrator'];

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[#f3f8f7] p-4 sm:px-[20px] sm:py-[15px] gap-[15px] overflow-x-hidden"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* ── Top Action Row: + Add User (Figma 1563:21731) ── */}
      <div className="flex items-center justify-end py-[5px] w-full">
        <button
          type="button"
          onClick={handleOpenAddModal}
          className="border border-[#218f8a] rounded-[10px] h-[40px] px-[15px] flex items-center gap-[8px] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_0px_rgba(36,140,135,0.18)] hover:opacity-95 transition-all cursor-pointer select-none"
          style={{
            backgroundImage: 'linear-gradient(161.61deg, rgb(22, 133, 128) 0%, rgb(85, 198, 194) 100%)',
          }}
        >
          <img src={figmaAddUserIcon} alt="" className="size-[18px]" />
          <span>Add User</span>
        </button>
      </div>

      {/* ── Top 3 KPI Summary Cards (Figma 1600:21587) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-[15px] w-full">
        {/* Card 1: Team members */}
        <div className="bg-white rounded-[10px] p-[15px] shadow-[0px_1px_4px_0px_rgba(33,33,33,0.03)] flex items-center gap-[15px]">
          <img src={figmaTeamMembersIcon} alt="" className="size-[34px] shrink-0" />
          <div className="flex flex-col">
            <span className="text-[#7d9290] text-[14px] font-medium leading-[20px]">
              Team members
            </span>
            <span className="text-[#102f2e] text-[20px] font-semibold leading-[28px]">
              {isLoading ? '—' : counts.total}
            </span>
          </div>
        </div>

        {/* Card 2: Active accounts */}
        <div className="bg-white rounded-[10px] p-[15px] shadow-[0px_1px_4px_0px_rgba(33,33,33,0.03)] flex items-center gap-[15px]">
          <img src={figmaActiveAccountsIcon} alt="" className="size-[34px] shrink-0" />
          <div className="flex flex-col">
            <span className="text-[#7d9290] text-[14px] font-medium leading-[20px]">
              Active accounts
            </span>
            <span className="text-[#102f2e] text-[20px] font-semibold leading-[28px]">
              {isLoading ? '—' : counts.active}
            </span>
          </div>
        </div>

        {/* Card 3: Deactivated */}
        <div className="bg-white rounded-[10px] p-[15px] shadow-[0px_1px_4px_0px_rgba(33,33,33,0.03)] flex items-center gap-[15px]">
          <div className="bg-[#f3e0e0] rounded-[9px] size-[34px] flex items-center justify-center shrink-0">
            <img src={figmaDeactivatedIcon} alt="" className="size-[18px]" />
          </div>
          <div className="flex flex-col">
            <span className="text-[#7d9290] text-[14px] font-medium leading-[20px]">
              Deactivated
            </span>
            <span className="text-[#102f2e] text-[20px] font-semibold leading-[28px]">
              {isLoading ? '—' : counts.deactivated}
            </span>
          </div>
        </div>
      </div>

      {/* ── Team Users Table (Figma 1600:21876) ── */}
      <div className="w-full overflow-x-auto flex-1">
        <div className="min-w-[780px] w-full bg-white rounded-[10px] border border-[#e7efee] shadow-[0px_3px_5px_0px_rgba(36,95,89,0.03)] overflow-hidden">
          {/* Table Header Row */}
          <div className="grid grid-cols-5 h-[50px] bg-[#f7faf9] border-b border-[#e7efee]">
            {['USER', 'ROLE', 'STARTED', 'LAST SIGN IN', 'STATUS'].map((heading) => (
              <div
                key={heading}
                className="flex items-center justify-center px-[15px] py-[11px]"
              >
                <span className="text-[#7d9290] text-[14px] font-bold leading-[20px]">
                  {heading}
                </span>
              </div>
            ))}
          </div>

          {/* Table Body Rows */}
          {isLoading ? (
            <div className="py-16 text-center text-[#7d9290] text-[13px]">
              Loading team members...
            </div>
          ) : staffList.length === 0 ? (
            <div className="py-16 text-center text-[#315451] text-[14px]">
              No team members found.
            </div>
          ) : (
            <div className="divide-y divide-[#e7efee]">
              {staffList.map((member) => {
                const initials = getInitials(member.name);
                const isActive = member.is_active !== false;
                const roleText = member.role_display || member.role || 'Staff';

                return (
                  <div
                    key={member.id}
                    onClick={() => openMemberDrawer(member)}
                    className="grid grid-cols-5 items-center py-[6px] min-h-[64px] bg-white hover:bg-[#f8fbfa] transition-colors cursor-pointer select-none"
                  >
                    {/* Col 1: USER */}
                    <div className="flex items-center justify-center px-[12px] py-[5px] min-w-0">
                      <div className="flex items-center gap-[10px] w-[195px] max-w-full">
                        <div className="bg-[#f2fffb] border border-[#c8e5d2] rounded-[9px] size-[38px] flex items-center justify-center shrink-0">
                          <span className="text-[#3f6562] text-[10px] font-bold leading-[16px]">
                            {initials}
                          </span>
                        </div>
                        <div className="flex flex-col items-start min-w-0">
                          <span className="text-[#102f2e] text-[14px] font-normal leading-[20px] truncate max-w-full">
                            {member.name}
                          </span>
                          <span className="text-[#315451] text-[10px] font-bold leading-[16px] truncate max-w-full">
                            {member.email}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Col 2: ROLE */}
                    <div className="flex items-center justify-center px-[10px] gap-1.5">
                      <span className="text-[#315451] text-[14px] font-normal leading-[20px] whitespace-nowrap">
                        {roleText}
                      </span>
                      {String(member.role || member.role_display).toLowerCase().includes('owner') && (
                        <span className="bg-[#eef8f7] border border-[#b2dcd7] text-[#1a8a7a] text-[10px] font-bold px-[6px] py-[1px] rounded-full uppercase tracking-wider">
                          Owner
                        </span>
                      )}
                    </div>

                    {/* Col 3: STARTED */}
                    <div className="flex items-center justify-center px-[10px]">
                      <span className="text-[#315451] text-[14px] font-normal leading-[20px] whitespace-nowrap">
                        {member.started || '15 Jan 2024'}
                      </span>
                    </div>

                    {/* Col 4: LAST SIGN IN */}
                    <div className="flex items-center justify-center px-[10px]">
                      <span className="text-[#315451] text-[14px] font-normal leading-[20px] whitespace-nowrap">
                        {member.last_login || '—'}
                      </span>
                    </div>

                    {/* Col 5: STATUS */}
                    <div className="flex items-center justify-center px-[10px]">
                      {isActive ? (
                        <span className="bg-[#17db77] text-[#e3ffe6] text-[12px] font-medium leading-[16px] px-[10px] py-[2px] rounded-[30px] whitespace-nowrap">
                          Active
                        </span>
                      ) : (
                        <span className="bg-[#fff7f6] border border-[#f1d0cd] text-[#bd534d] text-[12px] font-medium leading-[16px] px-[10px] py-[2px] rounded-[30px] whitespace-nowrap">
                          Deactivated
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          USER INFORMATION DRAWER (Figma 1600:21395 / 1600:21960 / 1600:22142)
      ══════════════════════════════════════════════════════════════════════ */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[1.5px] flex justify-end"
          onClick={() => {
            setSelectedMember(null);
            setIsRoleMenuOpen(false);
          }}
        >
          <div
            className="bg-[#f7faf9] w-full max-w-[470px] h-full shadow-[-15px_0px_45px_0px_rgba(23,59,56,0.19)] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-white border-b border-[#e2ecea] p-[22px] flex items-start justify-between shrink-0">
              <div className="flex flex-col">
                <span className="text-[#1a8a7a] text-[9px] font-bold tracking-[1.17px] uppercase leading-[13.5px]">
                  TEAM MEMBER
                </span>
                <h2 className="text-[#143c3b] text-[18px] font-semibold leading-[28px] pt-[5px]">
                  User information
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedMember(null);
                  setIsRoleMenuOpen(false);
                }}
                className="text-[#7d9290] hover:text-[#102f2e] text-[32px] leading-[32px] cursor-pointer"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto flex flex-col">
              {/* Profile Snapshot */}
              <div className="bg-white border-b border-[#e2ecea] p-[23px] flex flex-col items-center">
                <div className="bg-[#f2fffb] border border-[#c8e5d2] rounded-full size-[62px] flex items-center justify-center shrink-0">
                  <span className="text-[#3f6562] text-[16px] font-bold leading-[24px]">
                    {getInitials(selectedMember.name)}
                  </span>
                </div>
                <h3 className="text-[#294e4b] text-[14px] font-medium leading-[20px] pt-[10px]">
                  {selectedMember.name}
                </h3>
                <p className="text-[#859996] text-[12px] font-normal leading-[16px] pt-[4px] pb-[8px]">
                  {selectedMember.email}
                </p>
                <div className="py-[4px]">
                  {selectedMember.is_active !== false ? (
                    <span className="bg-[#17db77] text-[#e3ffe6] text-[12px] font-medium leading-[16px] px-[10px] py-[2px] rounded-[30px]">
                      Active
                    </span>
                  ) : (
                    <span className="bg-[#fff7f6] border border-[#f1d0cd] text-[#bd534d] text-[12px] font-medium leading-[16px] px-[10px] py-[2px] rounded-[30px]">
                      Deactivated
                    </span>
                  )}
                </div>
              </div>

              {/* Account Details & Role Cards */}
              <div className="p-[12px] flex flex-col gap-[10px]">
                {/* Account Details Card */}
                <div className="bg-white border border-[#dfeae8] rounded-[12px] p-[17px] flex flex-col">
                  <h4 className="text-[#315451] text-[14px] font-medium leading-[20px]">
                    Account details
                  </h4>
                  <div className="grid grid-cols-2 gap-x-[24px] gap-y-[16px] pt-[15px] pb-[5px]">
                    <div>
                      <span className="text-[#7d9290] text-[12px] font-medium leading-[16px] block">
                        User ID
                      </span>
                      <p className="text-[#3f6562] text-[14px] font-semibold leading-[20px] pt-[5px]">
                        USR-{String(selectedMember.id).padStart(3, '0')}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#7d9290] text-[12px] font-medium leading-[16px] block">
                        Started
                      </span>
                      <p className="text-[#3f6562] text-[14px] font-semibold leading-[20px] pt-[5px]">
                        {selectedMember.started || '15 Jan 2024'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#7d9290] text-[12px] font-medium leading-[16px] block">
                        Last login
                      </span>
                      <p className="text-[#3f6562] text-[14px] font-semibold leading-[20px] pt-[5px]">
                        {selectedMember.last_login || '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#7d9290] text-[12px] font-medium leading-[16px] block">
                        Phone
                      </span>
                      <p className="text-[#3f6562] text-[14px] font-semibold leading-[20px] pt-[5px]">
                        {selectedMember.phone || '+63 917 000 0001'}
                      </p>
                    </div>
                  </div>
                  {selectedMember.invite_pending && selectedMember.invite_url && (
                    <div className="pt-[14px] border-t border-[#edf3f2] mt-[10px]">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(selectedMember.invite_url);
                          showToast('Invitation link copied to clipboard!', 'success');
                        }}
                        className="w-full py-[8px] px-[12px] rounded-[8px] bg-[#eef8f7] border border-[#cde2df] text-[#1a8a7a] text-[12px] font-semibold hover:bg-[#e0f2f0] transition-colors cursor-pointer"
                      >
                        Copy Pending Invitation Link
                      </button>
                    </div>
                  )}
                </div>

                {/* Role & Permissions Card */}
                <div className="bg-white border border-[#dfeae8] rounded-[12px] p-[17px] flex flex-col relative">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[#315451] text-[14px] font-medium leading-[20px]">
                      Role & permissions
                    </h4>
                    {isSelectedMemberOwner && (
                      <span className="bg-[#eef8f7] border border-[#b2dcd7] text-[#1a8a7a] text-[10px] font-bold px-[7px] py-[2px] rounded-full uppercase tracking-wider">
                        Primary Owner
                      </span>
                    )}
                  </div>

                  {!isOwnerUser && isSelectedMemberOwner && (
                    <div className="mt-[10px] bg-[#fff9ea] border border-[#fde199] rounded-[8px] p-[10px] flex items-start gap-[8px]">
                      <span className="text-[14px] leading-none select-none">🔒</span>
                      <p className="text-[#7a5405] text-[11px] leading-[15px]">
                        <strong>Primary Owner Account:</strong> Only the Clinic Owner can modify or reassign ownership. The Owner role is protected and unavailable to administrators.
                      </p>
                    </div>
                  )}

                  <div className="pt-[9px] flex flex-col gap-[6px] relative">
                    <span className="text-[#7d9290] text-[12px] font-normal leading-[16px]">
                      Clinic role
                    </span>
                    {(() => {
                      const canModifyMember = isOwnerUser || !isSelectedMemberOwner;
                      return (
                        <>
                          <button
                            type="button"
                            disabled={isUpdatingMember || !canModifyMember}
                            onClick={() => {
                              if (canModifyMember) setIsRoleMenuOpen((prev) => !prev);
                            }}
                            className={`bg-[#fbfdfd] border border-[#dbe8e6] min-h-[39px] px-[12px] rounded-[9px] flex items-center justify-between w-full ${!canModifyMember ? 'opacity-70 cursor-not-allowed bg-[#f6f9f8]' : 'cursor-pointer'}`}
                            title={!canModifyMember ? 'Only Clinic Owners can modify an Owner account.' : ''}
                          >
                            <span className="text-[#315451] text-[12px] font-semibold">
                              {selectedRoleLabel}
                            </span>
                            {canModifyMember && <img src={figmaChevronDownRole} alt="" className="w-[10px] h-[6px]" />}
                          </button>
                          {!canModifyMember && (
                            <span className="text-[#7d9290] text-[10px] italic">
                              Only the Clinic Owner can modify an Owner account.
                            </span>
                          )}
                        </>
                      );
                    })()}

                    {/* Role Dropdown Menu (Figma 1600:22142) */}
                    {isRoleMenuOpen && (
                      <div className="absolute left-0 right-0 top-[72px] z-30 bg-white rounded-[5px] shadow-[0px_0px_2px_0px_rgba(0,0,0,0.25)] overflow-hidden py-1">
                        {availableRoleOptions.map((roleOpt) => (
                          <button
                            key={roleOpt}
                            type="button"
                            onClick={() => handleChangeMemberRole(roleOpt)}
                            className={`w-full text-left px-[16px] py-[10px] text-[12px] font-medium leading-[16px] hover:bg-[#f2f8f7] transition-colors cursor-pointer ${
                              selectedRoleLabel === roleOpt
                                ? 'text-[#1a8a7a] bg-[#eef8f7]'
                                : 'text-[#1e2939]'
                            }`}
                          >
                            {roleOpt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Role Permissions Summary Box (Figma 1600:21471) */}
                <div className="bg-[#f2f8f7] rounded-[9px] p-[12px] shadow-[0px_1px_2px_rgba(158,154,154,0.25)] flex flex-col gap-[8px]">
                  {activePermissions.map((perm) => (
                    <div key={perm} className="flex items-center gap-[7px]">
                      <img src={figmaPermCheck} alt="" className="size-[12px] shrink-0" />
                      <span className="text-[#64807d] text-[11px] font-normal leading-[14px]">
                        {perm}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer (1600:21395 Active vs 1600:21960 Deactivated) */}
            <div className="bg-white border-t border-[#e2ecea] px-[20px] py-[17px] flex items-center justify-between gap-4 shrink-0">
              <div className="flex flex-col">
                <span className="text-[#315451] text-[14px] font-bold leading-[20px]">
                  Account access
                </span>
                <span className="text-[#8a9c99] text-[12px] font-normal leading-[16px] pt-[3px]">
                  {selectedMember.is_active !== false
                    ? 'This user can currently sign in.'
                    : 'Account sign-in is disabled.'}
                </span>
              </div>

              {(() => {
                const canModifyMember = isOwnerUser || !isSelectedMemberOwner;
                const isSelf = Boolean(
                  (activeUser?.id && selectedMember.id === activeUser?.id) ||
                  (activeUser?.email && selectedMember.email === activeUser?.email)
                );
                const disabledStatusToggle = isUpdatingMember || isDeletingMember || !canModifyMember || isSelf;
                const disabledRemove = isUpdatingMember || isDeletingMember || isSelectedMemberOwner || isSelf;
                const toggleTooltip = !canModifyMember
                  ? 'Only Clinic Owners can modify an Owner account.'
                  : isSelf
                  ? 'You cannot deactivate your own account.'
                  : '';
                const removeTooltip = isSelectedMemberOwner
                  ? 'The primary Clinic Owner cannot be removed.'
                  : isSelf
                  ? 'You cannot remove your own account.'
                  : 'Permanently remove user';

                return (
                  <div className="flex items-center gap-[8px] shrink-0">
                    <button
                      type="button"
                      disabled={disabledRemove}
                      onClick={() => setMemberToRemove(selectedMember)}
                      title={removeTooltip}
                      className="bg-[#fff7f6] border border-[#f1d0cd] rounded-[10px] h-[40px] px-[13px] text-[#bd534d] text-[13px] font-bold leading-[20px] hover:bg-[#fde9e7] transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Remove
                    </button>

                    {selectedMember.is_active !== false ? (
                      <button
                        type="button"
                        disabled={disabledStatusToggle}
                        onClick={handleToggleAccountStatus}
                        title={toggleTooltip}
                        className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[15px] text-[#3f6562] text-[14px] font-bold leading-[20px] hover:bg-[#fff7f6] hover:border-[#f1d0cd] hover:text-[#bd534d] transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Deactivate account
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={disabledStatusToggle}
                        onClick={handleToggleAccountStatus}
                        title={toggleTooltip || 'Click to reactivate account'}
                        className="bg-[#fff7f6] border border-[#f1d0cd] rounded-[9px] min-h-[36px] px-[14px] text-[#bd534d] text-[14px] font-semibold leading-[20px] hover:bg-[#ddf4e7] hover:border-[#1a8a7a] hover:text-[#1a8a7a] transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Deactivated
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          ADD CLINIC USER MODAL (Figma 1608:20646 + 1609:20824)
      ══════════════════════════════════════════════════════════════════════ */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-4"
          onClick={() => {
            setShowAddModal(false);
            setIsAddRoleMenuOpen(false);
          }}
        >
          <div
            className="bg-white border border-[#dfeae8] rounded-[14px] p-[28px] w-full max-w-[493px] shadow-[0px_22px_60px_0px_rgba(23,61,57,0.25)] relative flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={() => {
                setShowAddModal(false);
                setIsAddRoleMenuOpen(false);
              }}
              className="absolute right-[18px] top-[14px] text-[#839896] hover:text-[#102f2e] text-[30px] leading-[30px] cursor-pointer"
              aria-label="Close"
            >
              ×
            </button>

            {/* Title */}
            <span className="text-[#1a8a7a] text-[9px] font-bold tracking-[1.17px] uppercase leading-[13.5px]">
              NEW TEAM MEMBER
            </span>
            <h2 className="text-[#102f2e] text-[18px] font-semibold leading-[28px] pt-[6px]">
              Add clinic user
            </h2>

            <form onSubmit={handleSendInvitation} noValidate className="flex flex-col pt-[20px]">
              {/* Full name & Email address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[14px]">
                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#7d9290] text-[10px] font-normal leading-[16px]">
                    Full name
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      if (formErrors.name) setFormErrors((p) => ({ ...p, name: '' }));
                    }}
                    placeholder="e.g. Dr. Maria Santos"
                    className={`bg-[#fbfdfd] border min-h-[39px] px-[12px] rounded-[9px] text-[12px] text-[#102f2e] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] ${
                      formErrors.name ? 'border-rose-400' : 'border-[#dbe8e6]'
                    }`}
                    required
                  />
                  {formErrors.name && (
                    <p className="text-[11px] text-rose-600 font-medium">{formErrors.name}</p>
                  )}
                </div>

                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#7d9290] text-[10px] font-normal leading-[16px]">
                    Email address
                  </label>
                  <input
                    type="email"
                    maxLength={255}
                    value={newEmail}
                    onChange={(e) => {
                      setNewEmail(e.target.value);
                      if (formErrors.email) setFormErrors((p) => ({ ...p, email: '' }));
                    }}
                    placeholder="e.g. maria@pivodental.com"
                    className={`bg-[#fbfdfd] border min-h-[39px] px-[12px] rounded-[9px] text-[12px] text-[#102f2e] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] ${
                      formErrors.email ? 'border-rose-400' : 'border-[#dbe8e6]'
                    }`}
                    required
                  />
                  {formErrors.email && (
                    <p className="text-[11px] text-rose-600 font-medium">{formErrors.email}</p>
                  )}
                </div>
              </div>

              {/* Clinic Role Dropdown (Figma 1609:20824) */}
              <div className="flex flex-col gap-[6px] pt-[14px] relative">
                <label className="text-[#7d9290] text-[10px] font-normal leading-[16px]">
                  Clinic role
                </label>
                <button
                  type="button"
                  onClick={() => setIsAddRoleMenuOpen((prev) => !prev)}
                  className="bg-[#fbfdfd] border border-[#dbe8e6] min-h-[39px] px-[15px] rounded-[9px] flex items-center justify-between w-full cursor-pointer"
                >
                  <span className="text-[#315451] text-[12px] font-medium leading-[16px]">
                    {newRole}
                  </span>
                  <img src={figmaChevronDownRole} alt="" className="w-[10px] h-[6px]" />
                </button>

                {isAddRoleMenuOpen && (
                  <div className="absolute left-0 right-0 top-[76px] z-30 bg-white rounded-[5px] shadow-[0px_0px_2px_0px_rgba(0,0,0,0.25)] overflow-hidden py-1">
                    {availableRoleOptions.map((roleOpt) => (
                      <button
                        key={roleOpt}
                        type="button"
                        onClick={() => {
                          setNewRole(roleOpt);
                          setIsAddRoleMenuOpen(false);
                        }}
                        className={`w-full text-left px-[16px] py-[10px] text-[12px] font-medium leading-[16px] hover:bg-[#f2f8f7] transition-colors cursor-pointer ${
                          newRole === roleOpt
                            ? 'text-[#1a8a7a] bg-[#eef8f7]'
                            : 'text-[#1e2939]'
                        }`}
                      >
                        {roleOpt}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer Buttons */}
              <div className="border-t border-[#e9f0ef] pt-[17px] mt-[22px] flex items-center justify-end gap-[8px]">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setIsAddRoleMenuOpen(false);
                  }}
                  className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[15px] text-[#3f6562] text-[14px] font-bold leading-[20px] hover:bg-[#f7faf9] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="border border-[#218f8a] rounded-[10px] h-[40px] px-[15px] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_0px_rgba(36,140,135,0.18)] hover:opacity-95 transition-all cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundImage: 'linear-gradient(165.56deg, rgb(22, 133, 128) 0%, rgb(85, 198, 194) 100%)',
                  }}
                >
                  {isSubmitting ? 'Sending...' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          INVITATION SENT MODAL (Figma 1611:20904)
      ══════════════════════════════════════════════════════════════════════ */}
      {showInviteSuccessModal && (
        <div
          className="fixed inset-0 z-50 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-4"
          onClick={() => setShowInviteSuccessModal(false)}
        >
          <div
            className="bg-white rounded-[30px] px-[35px] py-[30px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] w-full max-w-[485px] flex flex-col items-center gap-[35px]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Brand Pill */}
            <div className="bg-white/85 flex items-center justify-center gap-[8px] px-[20px] py-[5px] rounded-[38px]">
              <img src={pivodentLogoImg} alt="Pivodent" className="w-[40px] h-[43px] object-contain" />
              <span className="text-[#063e3f] text-[20px] font-bold tracking-tight">
                PIVODENT
              </span>
            </div>

            {/* Message + Done Button */}
            <div className="flex flex-col items-center gap-[20px] w-full">
              <p className="text-[24px] font-semibold text-center bg-gradient-to-r from-[#24888d] to-[#a9e3e6] bg-clip-text text-transparent">
                Invitation sent through email.
              </p>

              <p className="text-[#7d9290] text-[12px] text-center max-w-[360px]">
                If the email takes a few minutes or lands in Spam/Promotions (especially on school or corporate domains), you can also copy the direct link below:
              </p>

              {lastInviteUrl && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(lastInviteUrl);
                    showToast('Invitation link copied to clipboard!', 'success');
                  }}
                  className="w-full max-w-[415px] py-[11px] px-[15px] rounded-[10px] bg-[#f2f8f7] border border-[#cde2df] text-[#1a8a7a] text-[13px] font-semibold hover:bg-[#e5f3f1] transition-colors cursor-pointer"
                >
                  Copy Direct Invitation Link
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowInviteSuccessModal(false)}
                className="w-full max-w-[415px] py-[15px] rounded-[12px] bg-gradient-to-r from-[#24888d] to-[#a9e3e6] border border-white drop-shadow-[0px_2px_2px_rgba(0,0,0,0.25)] text-white text-[14px] font-semibold tracking-[0.35px] hover:opacity-95 transition-opacity cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete / Remove Staff Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(memberToRemove)}
        type="danger"
        title={memberToRemove ? `Remove ${memberToRemove.name}?` : 'Remove Staff Member?'}
        message={
          memberToRemove
            ? `This will permanently remove ${memberToRemove.name} (${memberToRemove.email}) from your clinic team and immediately revoke their dashboard access.`
            : ''
        }
        confirmText={isDeletingMember ? 'Removing...' : 'Remove User'}
        cancelText="Cancel"
        onConfirm={handleConfirmRemoveMember}
        onCancel={() => {
          if (!isDeletingMember) setMemberToRemove(null);
        }}
      />
    </div>
  );
}
