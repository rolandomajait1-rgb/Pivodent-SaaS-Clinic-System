import { useMemo } from 'react';
import assets from '../../assets';

const AVATAR_PALETTES = [
  { bg: '#e0f3f1', text: '#197d78' },
  { bg: '#e8eff9', text: '#527cb1' },
  { bg: '#f8eddf', text: '#9b7040' },
  { bg: '#eeeaf7', text: '#7562a6' },
];

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getInitials(name) {
  if (!name) return 'PT';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getDentistStatusBadge(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'completed') {
    return { label: 'Completed', bg: '#ddf4e7', color: '#21835d', fixedWidth: true };
  }
  if (s === 'serving' || s === 'in_progress' || s === 'in progress') {
    return { label: 'In progress', bg: '#dcf3f1', color: '#177c78', fixedWidth: true };
  }
  if (s === 'pending' || s === 'waiting' || s === 'checked_in') {
    return { label: 'Waiting', bg: '#fbedd8', color: '#a56e28', fixedWidth: false };
  }
  if (s === 'cancelled' || s === 'no_show' || s === 'no show' || s === 'missed' || s === 'rejected') {
    return { label: 'Cancelled', bg: '#fbe5e2', color: '#d6524c', fixedWidth: true };
  }
  return { label: 'Scheduled', bg: '#e6eef9', color: '#5574a6', fixedWidth: true };
}

function formatTime24h(rawTime) {
  if (!rawTime) return '09:00';
  const str = String(rawTime);
  if (str.includes(':')) {
    const [h, m] = str.split(':');
    return `${String(h).padStart(2, '0')}:${String(m || '00').slice(0, 2)}`;
  }
  return str.slice(0, 5);
}

function formatNextPatientTime(rawTime) {
  const hhmm = formatTime24h(rawTime);
  const [h, m] = hhmm.split(':');
  const hNum = parseInt(h, 10);
  if (Number.isNaN(hNum)) return hhmm;
  return `${hNum}:${m}`;
}

function getDurationMinutes(app) {
  if (app?.service?.duration_minutes) {
    return Number(app.service.duration_minutes) || 30;
  }
  if (app?.duration) {
    const parsed = parseInt(String(app.duration), 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return 30;
}

function formatPatientTypeLabel(app) {
  const raw = String(app?.patient_type || '').toLowerCase();
  if (raw.includes('returning')) return 'Returning patient';
  if (raw.includes('new')) return 'New patient';
  return 'Returning patient';
}

export default function DentistDashboard({
  todayAppointments = [],
  weeklyTreatments = [],
  stats = {},
  user,
  setActiveTab,
  onSelectAppointment,
  onOpenPatientProfile,
}) {
  const dentistFallbackName = user?.name || 'Assigned Dentist';

  const scheduleItems = useMemo(() => {
    if (!Array.isArray(todayAppointments) || todayAppointments.length === 0) {
      return [];
    }
    return todayAppointments.map((app, idx) => {
      const statusInfo = getDentistStatusBadge(app?.status);
      const palette = AVATAR_PALETTES[idx % AVATAR_PALETTES.length];
      const name = app?.patient?.full_name || app?.patient_name || 'Patient';
      const durationMinutes = getDurationMinutes(app);
      const serviceName = app?.service?.service_name || 'Routine Checkup';
      const assignedDentist = app?.dentist_name || app?.approver?.name || dentistFallbackName;
      return {
        id: app?.id || idx,
        raw: app,
        time: formatTime24h(app?.appointment_time),
        nextTimeLabel: formatNextPatientTime(app?.appointment_time),
        durationMinutes,
        durationShort: `${durationMinutes} min`,
        durationLong: `${durationMinutes} minutes`,
        name,
        initials: getInitials(name),
        avatarBg: palette.bg,
        avatarColor: palette.text,
        patient: app?.patient || { id: app?.patient_id, full_name: name },
        patientTypeLabel: formatPatientTypeLabel(app),
        serviceName,
        subtitle: `${serviceName} · ${assignedDentist}`,
        statusKey: String(app?.status || '').toLowerCase(),
        status: statusInfo.label,
        statusBg: statusInfo.bg,
        statusColor: statusInfo.color,
        statusFixedWidth: statusInfo.fixedWidth,
      };
    });
  }, [todayAppointments, dentistFallbackName]);

  const totalToday = stats.totalAppointmentsToday ?? scheduleItems.length;
  const completedToday =
    stats.completedToday ??
    scheduleItems.filter((item) => item.statusKey === 'completed').length;
  const remainingToday =
    stats.remainingToday ??
    scheduleItems.filter(
      (item) =>
        !['completed', 'cancelled', 'no_show', 'no show', 'missed', 'rejected'].includes(
          item.statusKey
        )
    ).length;
  const completionRate = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;

  // Next patient priority: Waiting -> Scheduled/Approved -> In progress -> first non-cancelled
  const nextPatientItem = useMemo(() => {
    if (scheduleItems.length === 0) return null;
    const waiting = scheduleItems.find((item) =>
      ['waiting', 'pending', 'checked_in'].includes(item.statusKey)
    );
    if (waiting) return waiting;
    const scheduled = scheduleItems.find((item) =>
      ['approved', 'confirmed', 'scheduled'].includes(item.statusKey)
    );
    if (scheduled) return scheduled;
    const inProgress = scheduleItems.find((item) =>
      ['serving', 'in_progress', 'in progress'].includes(item.statusKey)
    );
    if (inProgress) return inProgress;
    return null;
  }, [scheduleItems]);

  const chartDays = useMemo(() => {
    if (Array.isArray(weeklyTreatments) && weeklyTreatments.length > 0) {
      return WEEK_DAYS.map((dayLabel) => {
        const match = weeklyTreatments.find(
          (entry) => String(entry?.day || '').toLowerCase() === dayLabel.toLowerCase()
        );
        return {
          day: dayLabel,
          date: match?.date || null,
          count: Number(match?.count || 0),
        };
      });
    }
    return WEEK_DAYS.map((dayLabel) => ({ day: dayLabel, date: null, count: 0 }));
  }, [weeklyTreatments]);

  const maxWeeklyCount = useMemo(() => {
    return Math.max(...chartDays.map((d) => d.count), 0);
  }, [chartDays]);

  return (
    <div
      className="w-full flex flex-col gap-[15px]"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* Row 1: 2 KPI Cards (Figma 1796:61605) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-[15px]">
        {/* Card 1: My Patients Today (Figma 1796:61606) */}
        <div className="bg-white rounded-[10px] p-[15px] shadow-[0px_1px_4px_0px_rgba(33,33,33,0.03)] flex items-start gap-[10px] min-h-[100px]">
          <div className="bg-[#daf3f0] rounded-[9px] size-[34px] flex items-center justify-center shrink-0">
            <img
              src={assets.figmaDentistPatients}
              alt="My Patients Today"
              width={19}
              height={19}
              className="w-[19px] h-[19px] shrink-0"
            />
          </div>
          <div className="flex flex-col gap-[6px] min-w-0 flex-1">
            <div className="flex flex-col items-start">
              <span className="text-[#7d9290] text-[14px] font-medium leading-[20px] px-[5px]">
                My Patients Today
              </span>
              <span className="text-[#104645] text-[20px] font-semibold leading-[28px] px-[6px]">
                {totalToday}
              </span>
            </div>
            <span className="text-[#1a8a7a] text-[10px] font-normal leading-[16px] px-[5px]">
              {remainingToday} remaining
            </span>
          </div>
        </div>

        {/* Card 2: Completed (Figma 1842:29957) */}
        <div className="bg-white rounded-[10px] p-[15px] shadow-[0px_1px_4px_0px_rgba(33,33,33,0.03)] flex items-start gap-[10px] min-h-[100px]">
          <div className="bg-[#e1f5e9] rounded-[9px] size-[34px] flex items-center justify-center shrink-0">
            <img
              src={assets.figmaDentistCompleted}
              alt="Completed"
              width={18}
              height={18}
              className="w-[18px] h-[18px] shrink-0"
            />
          </div>
          <div className="flex flex-col gap-[6px] min-w-0 flex-1">
            <div className="flex flex-col items-start">
              <span className="text-[#7d9290] text-[14px] font-medium leading-[20px] px-[5px]">
                Completed
              </span>
              <span className="text-[#104645] text-[20px] font-semibold leading-[28px] px-[6px]">
                {completedToday}
              </span>
            </div>
            <span className="text-[#1a8a7a] text-[10px] font-normal leading-[16px] px-[5px]">
              {completionRate}% complete
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Today's Schedule + Next Patient Card (Figma 1842:30015) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[10px] w-full items-stretch">
        {/* Left: Today's Schedule (Figma 1842:30291) */}
        <article className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_5px_rgba(36,95,89,0.03)] flex flex-col w-full h-full overflow-hidden">
          <div className="border-b border-[#edf3f2] flex items-center justify-between min-h-[67px] px-[18px] py-[16px] gap-3">
            <div className="flex flex-col items-start min-w-0">
              <div className="flex items-center gap-[7px]">
                <h2 className="text-[#1b403e] text-[14px] font-bold leading-[20px]">
                  Today’s schedule
                </h2>
                <span className="bg-[#dff4f2] text-[#157d78] text-[10px] font-bold leading-[12px] px-[5px] py-[3px] min-w-[24px] text-center rounded-[8px]">
                  {String(scheduleItems.length).padStart(2, '0')}
                </span>
              </div>
              <p className="text-[#90a19f] text-[10px] font-normal leading-[16px] pt-[2px]">
                {remainingToday} remaining appointments
              </p>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab && setActiveTab('schedule')}
              className="flex items-center gap-[6px] text-[#167b77] text-[12px] font-medium leading-[16px] hover:opacity-80 transition-opacity cursor-pointer shrink-0"
            >
              <span>View full calendar</span>
              <img
                src={assets.figmaDentistArrowRight}
                alt=""
                width={15}
                height={15}
                className="w-[15px] h-[15px] shrink-0"
              />
            </button>
          </div>

          <div className="flex flex-col w-full flex-1">
            {scheduleItems.length === 0 ? (
              <div className="w-full flex-1 py-10 px-6 flex flex-col items-center justify-center text-center bg-[#fafcfb]">
                <div className="size-[42px] rounded-full bg-[#daf3f0] flex items-center justify-center mb-3">
                  <img
                    src={assets.figmaDentistPatients}
                    alt=""
                    width={19}
                    height={19}
                    className="w-[19px] h-[19px]"
                  />
                </div>
                <h3 className="text-[14px] font-semibold text-[#104645] mb-1">
                  No appointments scheduled today
                </h3>
                <p className="text-[12px] text-[#7d9290] max-w-xs mb-4">
                  Your schedule is currently open. Check the full calendar for upcoming days.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab && setActiveTab('schedule')}
                  className="px-4 py-2 rounded-[8px] text-[12px] font-semibold text-white bg-[#167b77] hover:bg-[#105f5c] transition-colors cursor-pointer"
                >
                  Open Calendar
                </button>
              </div>
            ) : (
              scheduleItems.map((item) => (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectAppointment && onSelectAppointment(item.raw)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectAppointment && onSelectAppointment(item.raw);
                    }
                  }}
                  className="border-b border-[#edf3f2] last:border-b-0 flex items-center min-h-[62px] px-[18px] py-[8px] hover:bg-[#f8fbfa] transition-colors cursor-pointer text-left w-full"
                >
                  {/* Time Column */}
                  <div className="flex flex-col items-start w-[56px] shrink-0">
                    <span className="text-[#104645] text-[12px] font-medium leading-[16px]">
                      {item.time}
                    </span>
                    <span className="text-[#315451] text-[8px] font-normal leading-[11px] pt-[2px]">
                      {item.durationShort}
                    </span>
                  </div>

                  {/* Avatar Initials */}
                  <div className="pr-[10px] shrink-0">
                    <div
                      className="size-[30px] rounded-[9px] flex items-center justify-center"
                      style={{ backgroundColor: item.avatarBg }}
                    >
                      <span
                        className="text-[8.5px] font-bold leading-[12px]"
                        style={{ color: item.avatarColor }}
                      >
                        {item.initials}
                      </span>
                    </div>
                  </div>

                  {/* Patient Info */}
                  <div className="flex-1 flex flex-col items-start min-w-0">
                    <span className="text-[#104645] text-[14px] font-medium leading-[20px] truncate max-w-full">
                      {item.name}
                    </span>
                    <span className="text-[#315451] text-[10px] font-normal leading-[16px] truncate max-w-full">
                      {item.subtitle}
                    </span>
                  </div>

                  {/* Status Pill (Figma Status 1305:19384-1305:19387) */}
                  <div className="pl-[10px] shrink-0">
                    <span
                      className={`inline-flex items-center justify-center px-[8px] py-[4px] rounded-[7px] text-[12px] font-medium leading-[16px] whitespace-nowrap ${
                        item.statusFixedWidth ? 'min-w-[80px]' : ''
                      }`}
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
                      onSelectAppointment && onSelectAppointment(item.raw);
                    }}
                    className="flex items-center justify-center pl-[8px] w-[30px] h-[24px] text-[#8ca09e] text-[16px] leading-[24px] tracking-[2px] hover:text-[#104645] cursor-pointer shrink-0"
                  >
                    •••
                  </button>
                </div>
              ))
            )}
          </div>
        </article>

        {/* Right: NEXT PATIENT Card (Figma 1842:30118) */}
        <article className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_5px_rgba(36,95,89,0.03)] flex flex-col items-center justify-center gap-[17px] px-[28px] py-[20px] w-full h-full min-h-[290px]">
          {nextPatientItem ? (
            <>
              <p className="text-[#17918c] text-[12px] font-bold leading-[16px] text-center uppercase tracking-[0.01em]">
                NEXT PATIENT · {nextPatientItem.nextTimeLabel}
              </p>

              <div className="flex flex-col items-center gap-[12px]">
                <div className="bg-[#ddf3f1] rounded-[18px] size-[62px] flex items-center justify-center shrink-0">
                  <span className="text-[#157e79] text-[16px] font-bold leading-[24px]">
                    {nextPatientItem.initials}
                  </span>
                </div>

                <div className="flex flex-col items-center text-center">
                  <h3 className="text-[#104645] text-[18px] font-semibold leading-[28px]">
                    {nextPatientItem.name}
                  </h3>
                  <p className="text-[#879a98] text-[12px] font-normal leading-[16px]">
                    {nextPatientItem.patientTypeLabel}
                  </p>
                </div>
              </div>

              <div className="border-t border-b border-[#ebf1f0] grid grid-cols-2 py-[13px] w-full">
                <div className="flex flex-col items-center justify-center px-2">
                  <span className="text-[#91a3a1] text-[9px] font-normal leading-[12px] text-center">
                    Service
                  </span>
                  <span className="text-[#385a57] text-[10px] font-bold leading-[14px] text-center pt-[4px] truncate max-w-full">
                    {nextPatientItem.serviceName}
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center px-2">
                  <span className="text-[#91a3a1] text-[9px] font-normal leading-[12px] text-center">
                    Duration
                  </span>
                  <span className="text-[#385a57] text-[10px] font-bold leading-[14px] text-center pt-[4px]">
                    {nextPatientItem.durationLong}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onOpenPatientProfile && onOpenPatientProfile(nextPatientItem.patient)
                }
                className="bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border border-[#218f8a] rounded-[10px] h-[40px] px-[15px] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_rgba(36,140,135,0.18)] hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
              >
                Open Patient Profile
              </button>
            </>
          ) : (
            <div className="flex flex-col items-center text-center gap-3 py-4">
              <p className="text-[#17918c] text-[12px] font-bold leading-[16px] uppercase">
                NEXT PATIENT
              </p>
              <div className="bg-[#ddf3f1] rounded-[18px] size-[62px] flex items-center justify-center">
                <img
                  src={assets.figmaDentistCompleted}
                  alt=""
                  width={18}
                  height={18}
                  className="w-[18px] h-[18px]"
                />
              </div>
              <div className="flex flex-col items-center">
                <h3 className="text-[#104645] text-[18px] font-semibold leading-[28px]">
                  All caught up
                </h3>
                <p className="text-[#879a98] text-[12px] font-normal leading-[16px] max-w-[230px]">
                  No remaining patients waiting in today’s queue.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab && setActiveTab('patients')}
                className="mt-1 bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border border-[#218f8a] rounded-[10px] h-[40px] px-[15px] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_rgba(36,140,135,0.18)] hover:brightness-110 transition-all cursor-pointer"
              >
                Browse My Patients
              </button>
            </div>
          )}
        </article>
      </div>

      {/* Row 3: Weekly Treatments Bar Chart Card (Figma 1796:61677 / 1842:30167) */}
      <article className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_5px_rgba(36,95,89,0.03)] flex flex-col w-full overflow-hidden">
        <div className="border-b border-[#edf3f2] flex items-center justify-between min-h-[67px] px-[18px] py-[16px] w-full">
          <div className="flex flex-col items-start">
            <h2 className="text-[#1b403e] text-[14px] font-bold leading-[20px]">
              Weekly treatments
            </h2>
            <p className="text-[#90a19f] text-[12px] font-normal leading-[16px] pt-[2px]">
              Completed services by day
            </p>
          </div>
        </div>

        <div className="flex items-end gap-[12px] sm:gap-[16px] h-[220px] pb-[20px] pt-[30px] px-[18px] sm:px-[35px] w-full">
          {chartDays.map((item) => {
            const hasActivity = item.count > 0;
            const barHeight =
              maxWeeklyCount > 0 && hasActivity
                ? Math.max(22, Math.round((item.count / maxWeeklyCount) * 148))
                : 10;

            return (
              <div
                key={item.day}
                className="flex flex-1 flex-col items-center justify-end gap-[8px] h-[170px] min-w-0 group"
                title={`${item.day}: ${item.count} completed treatment${item.count === 1 ? '' : 's'}`}
              >
                <div className="relative flex flex-col items-center justify-end">
                  {/* Hover value tooltip */}
                  <span className="absolute -top-[24px] left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none bg-[#104645] text-white text-[10px] font-semibold leading-[14px] px-[7px] py-[2px] rounded-[6px] whitespace-nowrap shadow-xs z-10">
                    {item.count}
                  </span>

                  <div
                    className={`w-[28px] sm:w-[36px] rounded-tl-[7px] rounded-tr-[7px] rounded-bl-[2px] rounded-br-[2px] bg-gradient-to-b from-[#4cc0bb] to-[#9de0dc] transition-all duration-300 group-hover:brightness-95 ${
                      hasActivity ? 'opacity-100' : 'opacity-30'
                    }`}
                    style={{ height: `${barHeight}px` }}
                  />
                </div>
                <span className="text-[#8da09e] text-[9px] font-normal leading-[12px] whitespace-nowrap">
                  {item.day}
                </span>
              </div>
            );
          })}
        </div>
      </article>
    </div>
  );
}
