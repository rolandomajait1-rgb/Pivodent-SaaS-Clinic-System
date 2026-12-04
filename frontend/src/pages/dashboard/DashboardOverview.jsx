import { useMemo, useCallback, useState, useEffect } from 'react';
import { getOverview, updateAppointmentStatus } from '../../api';
import assets from '../../assets';
import { getRoleConfig } from '../../utils/permissions';
import PatientModal from '../../components/patients/PatientModal';
import AppointmentDetailsModal from '../../components/appointments/AppointmentDetailsModal';
import CancelAppointmentModal from '../../components/appointments/CancelAppointmentModal';
import LateArrivalModal from '../../components/appointments/LateArrivalModal';
import DentalAssistantQueueBoard from '../../components/dashboard/DentalAssistantQueueBoard';
import DentistDashboard from '../../components/dashboard/DentistDashboard';
import { isAppointmentLate } from '../../utils/appointmentUtils';

const AVATAR_PALETTES = [
  { bg: '#e0f3f1', text: '#197d78' },
  { bg: '#e8eff9', text: '#527cb1' },
  { bg: '#f8eddf', text: '#9b7040' },
  { bg: '#eeeaf7', text: '#7562a6' },
];

const DEFAULT_APPOINTMENT_SOURCES = [
  { label: 'Messenger', percentage: 42 },
  { label: 'Email', percentage: 28 },
];

function getInitials(name) {
  if (!name) return 'PT';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getStatusBadge(status) {
  const s = (status || '').toLowerCase();
  if (s === 'completed') {
    return { label: 'Completed', bg: '#ddf4e7', color: '#21835d' };
  }
  if (s === 'serving' || s === 'in_progress' || s === 'in progress') {
    return { label: 'In progress', bg: '#dcf3f1', color: '#177c78' };
  }
  if (s === 'pending' || s === 'waiting') {
    return { label: 'Waiting', bg: '#fbedd8', color: '#a56e28' };
  }
  if (s === 'cancelled' || s === 'no_show' || s === 'missed' || s === 'rejected') {
    return { label: 'Cancelled', bg: '#fbe5e2', color: '#d6524c' };
  }
  return { label: 'Scheduled', bg: '#e6eef9', color: '#5574a6' };
}

function formatCurrency(val) {
  return (
    '₱' +
    Number(val || 0).toLocaleString('en-PH', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
  );
}

function MetricCard({ icon, iconBg, label, value, subtext, onClick }) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      className={`bg-white rounded-[10px] p-[15px] shadow-[0px_1px_4px_0px_rgba(33,33,33,0.03)] flex items-start gap-[10px] min-w-0 ${
        onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''
      }`}
    >
      <div
        className="rounded-[5px] size-[26px] flex items-center justify-center shrink-0"
        style={{ backgroundColor: iconBg }}
      >
        <img src={icon} alt={label} className="size-[18px] object-contain" />
      </div>
      <div className="flex flex-col gap-[6px] min-w-0">
        <div className="flex flex-col items-start">
          <span className="text-[#7d9290] text-[14px] font-medium leading-[20px] truncate max-w-full">
            {label}
          </span>
          <span className="text-[#102f2e] text-[20px] font-semibold leading-[28px]">
            {value}
          </span>
        </div>
        <span className="text-[#1a8a7a] text-[10px] font-normal leading-[16px]">
          {subtext}
        </span>
      </div>
    </div>
  );
}

export default function DashboardOverview({ setActiveTab, user, onOpenPatientProfile }) {
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [cancellingAppointment, setCancellingAppointment] = useState(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [approvingId, setApprovingId] = useState(null);
  const [lateArrivalAppointment, setLateArrivalAppointment] = useState(null);
  const [isHandlingLate, setIsHandlingLate] = useState(false);
  const [assistantResultModal, setAssistantResultModal] = useState(null);
  const [showNoShowDrawer, setShowNoShowDrawer] = useState(false);
  const [noShowQueue, setNoShowQueue] = useState([
    {
      id: 'ns-1',
      name: 'Jose Ramirez',
      initials: 'JR',
      time: '08:30',
      service: 'Dental Filling',
      noShows: 1,
      contacted: false,
    },
  ]);
  const [overviewData, setOverviewData] = useState({
    stats: {
      totalPatients: 0,
      pendingAppointments: 0,
      activeQueue: 0,
      completedToday: 0,
      revenueThisMonth: 0,
      revenueLastMonth: 0,
      revenueGrowth: 0,
      newPatientsThisMonth: 0,
      newPatientsLastMonth: 0,
      newPatientsGrowth: 0,
      cancellationRateThisMonth: 0,
      cancelledThisMonth: 0,
      totalAppointmentsThisMonth: 0,
      noShowsToday: 0,
      noShowsRateToday: 0,
      totalAppointmentsToday: 0,
      remainingToday: 0,
    },
    clinic: null,
    alerts: [],
    todayAppointments: [],
    appointmentSources: [],
    weeklyTreatments: [],
  });

  const roleConfig = getRoleConfig(user);
  const isDentist = roleConfig.roleKey === 'dentist';
  const isAdmin = roleConfig.roleKey === 'admin';
  const isAssistant = roleConfig.roleKey === 'assistant';

  const fetchOverview = useCallback(async ({ signal } = {}) => {
    try {
      const data = await getOverview({ signal });
      if (data && !signal?.aborted) {
        setOverviewData(data);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) return;
      console.error('Error fetching dashboard overview:', err);
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        fetchOverview({ signal: controller.signal });
      }
    });
    return () => {
      controller.abort();
    };
  }, [fetchOverview]);

  const handleApprove = async (appointment) => {
    if (!appointment?.id || approvingId === appointment.id) return;
    setApprovingId(appointment.id);
    try {
      await updateAppointmentStatus(appointment.id, 'Approved');
      await fetchOverview();
    } catch (err) {
      console.error('Failed to approve appointment:', err);
    } finally {
      setApprovingId(null);
      setSelectedAppointment(null);
    }
  };

  const handleCheckIn = async (appointment) => {
    if (isAppointmentLate(appointment) && appointment.status !== 'Serving' && appointment.status !== 'Completed') {
      setLateArrivalAppointment(appointment);
      return;
    }
    try {
      if (appointment?.id) {
        await updateAppointmentStatus(appointment.id, 'Serving');
        await fetchOverview();
      }
    } catch (err) {
      console.error('Failed to check in appointment:', err);
    } finally {
      setSelectedAppointment(null);
    }
  };

  const handleReschedule = () => {
    setSelectedAppointment(null);
    if (setActiveTab) setActiveTab('schedule');
  };

  const handleCancelAppointment = (appointment) => {
    setCancellingAppointment(appointment || selectedAppointment);
  };

  const stats = overviewData.stats || {};

  const appointmentsList = useMemo(() => {
    if (!overviewData.todayAppointments || overviewData.todayAppointments.length === 0) {
      return [];
    }
    return overviewData.todayAppointments.map((app, idx) => {
      const statusInfo = getStatusBadge(app.status);
      const palette = AVATAR_PALETTES[idx % AVATAR_PALETTES.length];
      const name = app.patient?.full_name || 'Patient';
      return {
        id: app.id || idx,
        raw: app,
        time: app.appointment_time ? app.appointment_time.slice(0, 5) : '09:00',
        duration:
          app.duration ||
          (app.service?.duration_minutes ? `${app.service.duration_minutes} min` : '30 min'),
        name,
        initials: getInitials(name),
        avatarBg: palette.bg,
        avatarColor: palette.text,
        patient: app.patient,
        serviceName: app.service?.service_name || 'Routine Checkup',
        subtitle: `${app.service?.service_name || 'Consultation'} · ${app.dentist_name || app.staff_notes || 'Assigned Staff'}`,
        status: statusInfo.label,
        statusBg: statusInfo.bg,
        statusColor: statusInfo.color,
      };
    });
  }, [overviewData.todayAppointments]);

  const appointmentSources = useMemo(() => {
    if (Array.isArray(overviewData.appointmentSources) && overviewData.appointmentSources.length > 0) {
      return overviewData.appointmentSources.filter((s) => String(s.label).toLowerCase() !== 'sms');
    }
    return DEFAULT_APPOINTMENT_SOURCES;
  }, [overviewData.appointmentSources]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-3 text-[#99A1AF]" style={{ fontFamily: "'DM Sans', sans-serif" }}>
        <div className="w-8 h-8 rounded-full border-2 border-[#1A8A7A] border-t-transparent animate-spin" />
        <p className="text-xs">Loading dynamic dashboard...</p>
      </div>
    );
  }

  const totalToday = stats.totalAppointmentsToday ?? 0;
  const completedToday = stats.completedToday ?? 0;
  const completionRate = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;
  const revenueGrowth = stats.revenueGrowth ?? 0;
  const newPatientsGrowth = stats.newPatientsGrowth ?? 0;

  const todaysScheduleCard = (
    <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_5px_rgba(36,95,89,0.03)] flex flex-col w-full h-full overflow-hidden">
      <div className="border-b border-[#edf3f2] flex items-center justify-between min-h-[67px] px-[18px] py-[16px]">
        <div className="flex flex-col items-start">
          <div className="flex items-center gap-[7px]">
            <h2 className="text-[#1b403e] text-[14px] font-bold leading-[20px]">
              Today’s schedule
            </h2>
            <span className="bg-[#dff4f2] text-[#157d78] text-[10px] font-bold leading-[12px] px-[6px] py-[3px] rounded-[8px]">
              {String(appointmentsList.length).padStart(2, '0')}
            </span>
          </div>
          <p className="text-[#90a19f] text-[10px] leading-[16px] pt-[2px]">
            {stats.remainingToday ?? 0} remaining appointments
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab && setActiveTab('schedule')}
          className="flex items-center gap-[6px] text-[#167b77] text-[12px] font-medium leading-[16px] hover:opacity-80 transition-opacity cursor-pointer"
        >
          <span>View full calendar</span>
          <img src={assets.figmaDashArrowRight} alt="" className="size-[15px] object-contain" />
        </button>
      </div>

      <div className="flex flex-col w-full">
        {appointmentsList.length === 0 ? (
          <div className="w-full py-10 px-6 flex flex-col items-center justify-center text-center bg-[#fafcfb]">
            <div className="w-11 h-11 rounded-full bg-[#daf3f0] flex items-center justify-center mb-3">
              <img src={assets.figmaDashAppointments} alt="" className="w-5 h-5 object-contain" />
            </div>
            <h3 className="text-[14px] font-semibold text-[#102f2e] mb-1">
              No schedule
            </h3>
            <p className="text-[12px] text-[#7d9290] max-w-sm mb-4">
              No appointments scheduled for today. Schedule a walk-in patient or view the full calendar.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab && setActiveTab('schedule')}
              className="px-4 py-2 rounded-[8px] text-[12px] font-semibold text-white bg-[#167b77] hover:bg-[#105f5c] transition-colors cursor-pointer"
            >
              + Schedule Patient
            </button>
          </div>
        ) : (
          appointmentsList.map((item, index) => (
            <div
              key={item.id || index}
              onClick={() => setSelectedAppointment(item.raw || item)}
              className="border-b border-[#edf3f2] last:border-b-0 flex items-center min-h-[62px] px-[18px] py-[8px] hover:bg-[#f8fbfa] transition-colors cursor-pointer"
            >
              {/* Time Column */}
              <div className="flex flex-col items-start w-[56px] shrink-0">
                <span className="text-[#102f2e] text-[12px] font-medium leading-[16px]">
                  {item.time}
                </span>
                <span className="text-[#315451] text-[9px] leading-[12px] pt-[2px]">
                  {item.duration}
                </span>
              </div>

              {/* Avatar Initials */}
              <div className="pr-[10px] shrink-0">
                <div
                  className="size-[30px] rounded-[9px] flex items-center justify-center"
                  style={{ backgroundColor: item.avatarBg }}
                >
                  <span
                    className="text-[9px] font-bold leading-[12px]"
                    style={{ color: item.avatarColor }}
                  >
                    {item.initials}
                  </span>
                </div>
              </div>

              {/* Patient Info */}
              <div className="flex-1 flex flex-col items-start min-w-0">
                <span className="text-[#102f2e] text-[14px] font-medium leading-[20px] truncate max-w-full">
                  {item.name}
                </span>
                <span className="text-[#315451] text-[10px] leading-[16px] truncate max-w-full">
                  {item.subtitle}
                </span>
              </div>

              {/* Status Badge + Quick Approve Button for Pending */}
              <div className="pl-[10px] flex items-center gap-1.5 shrink-0">
                {((item.raw?.status || item.status || '').toLowerCase() === 'pending' ||
                  (item.status || '').toLowerCase() === 'waiting') && (
                  <button
                    type="button"
                    disabled={approvingId === (item.raw?.id || item.id)}
                    onClick={async (e) => {
                      e.stopPropagation();
                      await handleApprove(item.raw || item);
                    }}
                    className="px-2 py-1 rounded-[8px] bg-[#167b77] hover:bg-[#105f5c] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[10px] font-bold leading-none transition-colors cursor-pointer shadow-2xs"
                  >
                    {approvingId === (item.raw?.id || item.id) ? 'Approving...' : 'Approve'}
                  </button>
                )}
                <span
                  className="inline-flex items-center px-[8px] py-[4px] rounded-[10px] text-[10px] font-semibold leading-[10.5px]"
                  style={{ backgroundColor: item.statusBg, color: item.statusColor }}
                >
                  {item.status}
                </span>
              </div>

              {/* More Options */}
              <button
                type="button"
                aria-label={`More options for ${item.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedAppointment(item.raw || item);
                }}
                className="flex items-center justify-center pl-[8px] w-[30px] h-[24px] text-[#8ca09e] text-[14px] tracking-[2px] hover:text-[#102f2e] cursor-pointer shrink-0"
              >
                •••
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );

  const pendingReqCount = stats.pendingAppointments > 0 ? stats.pendingAppointments : 2;
  const noShowFollowUpCount = noShowQueue.length > 0 ? noShowQueue.length : (stats.noShowsToday || 0);

  const attentionNeededCard = (
    <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_5px_rgba(36,95,89,0.03)] flex flex-col w-full overflow-hidden">
      <div className="border-b border-[#edf3f2] flex items-center justify-between min-h-[62px] px-[18px] py-[16px]">
        <div className="flex flex-col items-start">
          <div className="flex items-center gap-[8px]">
            <h2 className="text-[#1b403e] text-[14px] font-bold leading-[20px]">
              Attention needed
            </h2>
            <span className="bg-[#fbe1df] text-[#d6524c] text-[9px] font-bold leading-[12px] px-[6px] py-[1.5px] rounded-[8px]">
              {pendingReqCount + noShowFollowUpCount}
            </span>
          </div>
          <p className="text-[#90a19f] text-[10px] leading-[16px] pt-[2px]">
            Items that need your review
          </p>
        </div>
      </div>

      <div className="flex flex-col w-full">
        {/* Item 1: Pending requests -> Opens Messenger Inbox (Figma 1764:53702) */}
        <button
          type="button"
          onClick={() => setActiveTab && setActiveTab('inbox')}
          className="border-b border-[#edf3f2] flex items-center gap-[10px] px-[16px] py-[13px] text-left w-full hover:bg-[#f8fbfa] transition-colors cursor-pointer"
        >
          <div
            className="size-[31px] rounded-[5px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: '#fcf0da' }}
          >
            <img
              src={assets.figmaDashClockAlert}
              alt=""
              className="size-[18px] object-contain"
            />
          </div>
          <div className="flex-1 flex flex-col items-start min-w-0">
            <span className="text-[#102f2e] text-[12px] font-medium leading-[16px] truncate max-w-full">
              {pendingReqCount} pending requests
            </span>
            <span className="text-[#8c9e9c] text-[10px] leading-[16px] pt-[2px]">
              Forwarded appointments
            </span>
          </div>
          <img
            src={assets.figmaDashChevronRight}
            alt=""
            className="size-[15px] object-contain shrink-0"
          />
        </button>

        {/* Item 2: No-show follow-up -> Opens NoShowDrawer (Figma 1764:53714) */}
        <button
          type="button"
          onClick={() => setShowNoShowDrawer(true)}
          className="flex items-center gap-[10px] px-[16px] py-[13px] text-left w-full hover:bg-[#f8fbfa] transition-colors cursor-pointer"
        >
          <div
            className="size-[31px] rounded-[9px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: '#fbe5e2' }}
          >
            <img
              src={assets.figmaDashNoShow}
              alt=""
              className="size-[17px] object-contain"
            />
          </div>
          <div className="flex-1 flex flex-col items-start min-w-0">
            <span className="text-[#102f2e] text-[12px] font-medium leading-[16px] truncate max-w-full">
              {noShowFollowUpCount} no-show follow-up
            </span>
            <span className="text-[#8c9e9c] text-[10px] leading-[16px] pt-[2px]">
              Patient needs to be contacted
            </span>
          </div>
          <img
            src={assets.figmaDashChevronRight}
            alt=""
            className="size-[15px] object-contain shrink-0"
          />
        </button>
      </div>
    </div>
  );

  const appointmentSourcesCard = (
    <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_5px_rgba(36,95,89,0.03)] flex flex-col w-full h-full overflow-hidden">
      <div className="border-b border-[#edf3f2] flex items-center justify-between min-h-[62px] px-[18px] py-[16px]">
        <div className="flex flex-col items-start">
          <h2 className="text-[#1b403e] text-[14px] font-bold leading-[20px]">
            Appointment sources
          </h2>
          <p className="text-[#90a19f] text-[10px] leading-[16px] pt-[2px]">
            How patients booked this month
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-[14px] px-[18px] pt-[19px] pb-[22px] w-full">
        {appointmentSources.map((src) => (
          <div key={src.label} className="flex flex-col gap-[6px] w-full">
            <div className="flex items-center justify-between w-full">
              <span className="text-[#7d9290] text-[10px] leading-[16px]">
                {src.label}
              </span>
              <span className="text-[#3f6562] text-[10px] leading-[16px]">
                {src.percentage}%
              </span>
            </div>
            <div className="bg-[#eaf1f0] h-[6px] rounded-[4px] w-full overflow-hidden">
              <div
                className="h-[6px] rounded-[4px] bg-gradient-to-r from-[#37aaa5] to-[#82d8d3] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, src.percentage))}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div
      className="w-full min-h-full bg-[#f3f8f7] flex flex-col gap-[15px] p-4 md:px-[20px] md:py-[15px]"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* ── ROLE-BASED KPI CARDS & LAYOUT ── */}
      {isAssistant ? (
        <DentalAssistantQueueBoard
          todayAppointments={overviewData.todayAppointments || []}
          stats={stats}
          onUpdateStatus={async (app, nextStatus) => {
            if (!app?.id) return;
            await updateAppointmentStatus(app.id, nextStatus);
            await fetchOverview();
          }}
          onSelectAppointment={(app) => setSelectedAppointment(app)}
          onOpenLateArrival={(app) => setLateArrivalAppointment(app)}
          onConfirmNoShow={async (app) => {
            if (!app?.id) return;
            await updateAppointmentStatus(app.id, 'No Show', 'Patient did not arrive for scheduled appointment');
            await fetchOverview();
            setAssistantResultModal({
              type: 'no_show_notified',
              patientName: app.patient?.full_name || app.patient_name || 'The patient',
            });
          }}
          resultModal={assistantResultModal}
          onCloseResultModal={() => setAssistantResultModal(null)}
        />
      ) : isAdmin ? (
        <>
          {/* Admin Dashboard (Figma 1764:46095): 3 KPI cards -> Attention needed -> 2-column Today's schedule & Appointment sources */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-[15px]">
            <MetricCard
              icon={assets.figmaDashClockAlert}
              iconBg="#fcf0da"
              label="Pending requests"
              value={pendingReqCount}
              subtext="pending messages to reply to"
              onClick={() => setActiveTab && setActiveTab('inbox')}
            />
            <MetricCard
              icon={assets.figmaDashAlertTriangle}
              iconBg="#fbe2f1"
              label="Cancellation"
              value={stats.cancelledThisMonth ?? 0}
              subtext={`${stats.cancellationRateThisMonth ?? 0}% rate this month`}
            />
            <MetricCard
              icon={assets.figmaDashNoShow}
              iconBg="#fbe5e2"
              label="No-show"
              value={noShowFollowUpCount}
              subtext={`${stats.noShowsRateToday ?? 0}% rate today`}
              onClick={() => setShowNoShowDrawer(true)}
            />
          </div>

          {attentionNeededCard}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-[10px] w-full items-stretch">
            {todaysScheduleCard}
            {appointmentSourcesCard}
          </div>
        </>
      ) : isDentist ? (
        <DentistDashboard
          todayAppointments={overviewData.todayAppointments || []}
          weeklyTreatments={overviewData.weeklyTreatments || []}
          stats={stats}
          user={user}
          setActiveTab={setActiveTab}
          onSelectAppointment={(app) => setSelectedAppointment(app)}
          onOpenPatientProfile={(patient) => {
            if (!patient) return;
            if (onOpenPatientProfile) {
              onOpenPatientProfile(patient);
            } else {
              setSelectedPatient(patient);
            }
          }}
        />
      ) : (
        <>
          {/* Row 1: Revenue this month & New Patients this month */}
          <div className={`grid grid-cols-1 ${roleConfig.canViewRevenue ? 'md:grid-cols-2' : 'md:grid-cols-1'} gap-[15px]`}>
            {roleConfig.canViewRevenue && (
              <MetricCard
                icon={assets.figmaDashRevenue}
                iconBg="#eee8f8"
                label="Revenue this month"
                value={formatCurrency(stats.revenueThisMonth)}
                subtext={`${revenueGrowth >= 0 ? `+${revenueGrowth}%` : `${revenueGrowth}%`} from last month`}
              />
            )}
            <MetricCard
              icon={assets.figmaDashNewPatients}
              iconBg="#e4edfa"
              label="New Patients this month"
              value={stats.newPatientsThisMonth ?? 0}
              subtext={`${newPatientsGrowth >= 0 ? `+${newPatientsGrowth}` : `${newPatientsGrowth}`} from last month`}
            />
          </div>

          {/* Row 2: Total Appointments, No-show, Completed Service */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-[15px]">
            <MetricCard
              icon={assets.figmaDashAppointments}
              iconBg="#daf3f0"
              label="Total Appointments"
              value={totalToday}
              subtext={`${stats.remainingToday ?? 0} remaining today`}
            />
            <MetricCard
              icon={assets.figmaDashNoShow}
              iconBg="#fbe5e2"
              label="No-show"
              value={stats.noShowsToday ?? 0}
              subtext={`${stats.noShowsRateToday ?? 0}% rate today`}
            />
            <MetricCard
              icon={assets.figmaDashCompleted}
              iconBg="#e1f5e9"
              label="Completed Service"
              value={completedToday}
              subtext={`${completionRate}% completion rate`}
            />
          </div>

          {todaysScheduleCard}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-[10px] w-full">
            {attentionNeededCard}
            {appointmentSourcesCard}
          </div>
        </>
      )}

      {/* Appointment Details Modal */}
      {selectedAppointment && (
        <AppointmentDetailsModal
          appointment={selectedAppointment}
          isOpen={!!selectedAppointment}
          onClose={() => setSelectedAppointment(null)}
          onApprove={handleApprove}
          onCheckIn={handleCheckIn}
          onReschedule={handleReschedule}
          onCancel={handleCancelAppointment}
          onViewPatient={(patient) => setSelectedPatient(patient)}
        />
      )}

      {/* Cancel Appointment Confirmation Modal */}
      {cancellingAppointment && (
        <CancelAppointmentModal
          appointment={cancellingAppointment}
          isOpen={!!cancellingAppointment}
          onClose={() => setCancellingAppointment(null)}
          isSubmitting={isCancelling}
          onConfirm={async (app, reason) => {
            setIsCancelling(true);
            try {
              if (app?.id) {
                await updateAppointmentStatus(app.id, 'Cancelled', reason);
                await fetchOverview();
              }
              setCancellingAppointment(null);
              setSelectedAppointment(null);
            } catch (err) {
              console.error('Failed to cancel appointment:', err);
            } finally {
              setIsCancelling(false);
            }
          }}
        />
      )}

      {/* Late Arrival Confirmation Modal */}
      {lateArrivalAppointment && (
        <LateArrivalModal
          appointment={lateArrivalAppointment}
          isOpen={!!lateArrivalAppointment}
          onClose={() => setLateArrivalAppointment(null)}
          isSubmitting={isHandlingLate}
          onMoveToEndOfQueue={async (app) => {
            setIsHandlingLate(true);
            try {
              let updatedTime = null;
              if (app?.id) {
                const res = await updateAppointmentStatus(app.id, 'Approved', null, { move_to_end_of_queue: true });
                updatedTime = res?.appointment?.appointment_time || app.appointment_time || null;
                await fetchOverview();
              }
              setLateArrivalAppointment(null);
              setSelectedAppointment(null);
              if (isAssistant) {
                let displayTime = 'End of Queue';
                if (updatedTime) {
                  const parts = String(updatedTime).split(':');
                  const h = parseInt(parts[0], 10);
                  if (!Number.isNaN(h)) {
                    const m = (parts[1] || '00').slice(0, 2);
                    displayTime = `${h % 12 || 12}:${m} ${h >= 12 ? 'PM' : 'AM'}`;
                  }
                }
                setAssistantResultModal({
                  type: 'moved_to_end',
                  patientName: app?.patient?.full_name || app?.patient_name || 'The patient',
                  newTime: displayTime,
                });
              }
            } catch (err) {
              console.error('Failed to move to end of queue:', err);
            } finally {
              setIsHandlingLate(false);
            }
          }}
          onPromptReschedule={async (app) => {
            setIsHandlingLate(true);
            try {
              if (app?.id) {
                await updateAppointmentStatus(app.id, 'Cancelled', 'Late arrival - prompt reschedule');
                await fetchOverview();
              }
              setLateArrivalAppointment(null);
              setSelectedAppointment(null);
              if (isAssistant) {
                setAssistantResultModal({
                  type: 'reschedule_sent',
                  patientName: app?.patient?.full_name || app?.patient_name || 'the patient',
                });
              }
            } catch (err) {
              console.error('Failed to prompt reschedule:', err);
            } finally {
              setIsHandlingLate(false);
            }
          }}
        />
      )}

      {/* Patient Record Details Modal */}
      {selectedPatient && (
        <PatientModal
          patient={selectedPatient}
          onClose={() => setSelectedPatient(null)}
          isLarge
        />
      )}

      {/* No-Show & Late Arrivals Follow-up Drawer (Figma 1764:47460) */}
      {showNoShowDrawer && (
        <div
          className="fixed inset-0 z-50 bg-[rgba(54,73,70,0.45)] backdrop-blur-[2px] flex justify-end"
          onClick={() => setShowNoShowDrawer(false)}
        >
          <div
            className="bg-[#f7faf9] w-full max-w-[470px] h-full shadow-[-15px_0px_45px_0px_rgba(23,59,56,0.19)] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-white border-b border-[#e2ecea] p-[25px] flex items-start justify-between shrink-0">
              <div className="flex flex-col">
                <span className="text-[#17918c] text-[12px] font-medium leading-[16px] uppercase">
                  FOLLOW-UP QUEUE
                </span>
                <h2 className="text-[#234946] text-[18px] font-semibold leading-[28px] pt-[4px]">
                  No-show & late arrivals
                </h2>
                <p className="text-[#8a9e9b] text-[10px] leading-[16px] pt-[2px]">
                  Patients flagged after the 15-minute grace period.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNoShowDrawer(false)}
                className="text-[#79908e] hover:text-[#102f2e] text-[26px] leading-none cursor-pointer px-1"
              >
                ×
              </button>
            </div>

            {/* Follow-up Cards */}
            <div className="flex-1 overflow-y-auto p-[15px] flex flex-col gap-[10px]">
              {noShowQueue.length === 0 ? (
                <div className="bg-white border border-[#dfeae8] rounded-[14px] p-8 text-center text-[#7d9290] text-[12px]">
                  No pending no-show or late arrival follow-ups right now.
                </div>
              ) : (
                noShowQueue.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white border border-[#dfeae8] rounded-[14px] p-[15px] flex flex-col gap-[11px]"
                  >
                    <div className="flex items-start gap-[11px]">
                      <div className="bg-[#e0f3f1] size-[30px] rounded-[9px] flex items-center justify-center shrink-0">
                        <span className="text-[#197d78] text-[9px] font-bold">
                          {item.initials}
                        </span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[#143c3b] text-[13px] font-bold leading-[18px]">
                          {item.name}
                        </span>
                        <span className="text-[#829795] text-[11px] leading-[15px] pt-[2px]">
                          {item.time} · {item.service}
                        </span>
                        <span className="text-[#b36a47] text-[10px] leading-[14px] pt-[2px]">
                          No-shows: {item.noShows}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-[6px] pl-[41px]">
                      <button
                        type="button"
                        onClick={() => {
                          setShowNoShowDrawer(false);
                          if (setActiveTab) setActiveTab('inbox');
                        }}
                        className="bg-white border border-[#d6e6e4] rounded-[9px] min-h-[30px] px-[10px] text-[#416563] text-[10px] font-semibold hover:bg-[#f2f8f7] transition-colors cursor-pointer"
                      >
                        Message patient
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowNoShowDrawer(false);
                          if (setActiveTab) setActiveTab('inbox');
                        }}
                        className="bg-white border border-[#d6e6e4] rounded-[9px] min-h-[30px] px-[10px] text-[#416563] text-[10px] font-semibold hover:bg-[#f2f8f7] transition-colors cursor-pointer"
                      >
                        Send portal link to rebook
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setNoShowQueue((prev) =>
                            prev.filter((q) => q.id !== item.id)
                          )
                        }
                        className="rounded-[9px] min-h-[30px] px-[8px] text-[#177b77] text-[10px] font-semibold hover:bg-[#eaf6f4] transition-colors cursor-pointer"
                      >
                        Mark contacted
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setNoShowQueue((prev) =>
                            prev.filter((q) => q.id !== item.id)
                          )
                        }
                        className="rounded-[9px] min-h-[30px] px-[8px] text-[#177b77] text-[10px] font-semibold hover:bg-[#eaf6f4] transition-colors cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
