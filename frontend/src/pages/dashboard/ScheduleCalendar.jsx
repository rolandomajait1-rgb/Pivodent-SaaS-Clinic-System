import { useState, useEffect, useCallback, useMemo } from 'react';
import { getAppointments, getServices, updateAppointmentStatus } from '../../api';
import { useNotifications } from '../../context/NotificationContext';
import AppointmentDetailsModal from '../../components/appointments/AppointmentDetailsModal';
import CancelAppointmentModal from '../../components/appointments/CancelAppointmentModal';
import CreateAppointmentModal from '../../components/appointments/CreateAppointmentModal';
import LateArrivalModal from '../../components/appointments/LateArrivalModal';
import { isAppointmentLate } from '../../utils/appointmentUtils';
import {
  CaretRight,
  Plus,
  X,
} from '@phosphor-icons/react';

const formatDateString = (date) => {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatTime = (timeString) => {
  if (!timeString) return '—';
  const parts = String(timeString).split(':');
  const h = parseInt(parts[0], 10);
  const m = parts[1] || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  const formattedHours = h % 12 || 12;
  return `${formattedHours}:${m} ${ampm}`;
};

const TIME_SLOTS = [
  { label: '08:00 AM', value: '08:00:00', figmaLabel: '08:00' },
  { label: '09:00 AM', value: '09:00:00', figmaLabel: '9:00' },
  { label: '10:00 AM', value: '10:00:00', figmaLabel: '10:00' },
  { label: '11:00 AM', value: '11:00:00', figmaLabel: '11:00' },
  { label: '12:00 PM', value: '12:00:00', figmaLabel: '12:00' },
  { label: '01:00 PM', value: '13:00:00', figmaLabel: '13:00' },
  { label: '02:00 PM', value: '14:00:00', figmaLabel: '14:00' },
  { label: '03:00 PM', value: '15:00:00', figmaLabel: '15:00' },
  { label: '04:00 PM', value: '16:00:00', figmaLabel: '16:00' },
  { label: '05:00 PM', value: '17:00:00', figmaLabel: '17:00' },
  { label: '06:00 PM', value: '18:00:00', figmaLabel: '18:00' },
  { label: '07:00 PM', value: '19:00:00', figmaLabel: '19:00' },
];

function getStatusTheme(status) {
  const s = (status || '').toLowerCase();
  if (s === 'completed') {
    return { bg: '#ddf4e7', border: '#21835d', text: '#21835d' };
  }
  if (s === 'serving' || s === 'in_progress' || s === 'in progress') {
    return { bg: '#dcf3f1', border: '#177c78', text: '#177c78' };
  }
  if (s === 'pending' || s === 'waiting') {
    return { bg: '#fbedd8', border: '#a56e28', text: '#a56e28' };
  }
  if (s === 'cancelled' || s === 'no_show' || s === 'missed' || s === 'rejected') {
    return { bg: '#f4dddd', border: '#83212b', text: '#83212b' };
  }
  return { bg: '#e6eef9', border: '#5574a6', text: '#5574a6' };
}

export default function ScheduleCalendar() {
  const { showToast, refreshNotifications } = useNotifications();

  const [appointments, setAppointments] = useState([]);
  const [services, setServices] = useState([]);

  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState('week'); // 'day' | 'week' | 'month'

  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [cancellingAppointment, setCancellingAppointment] = useState(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [lateArrivalAppointment, setLateArrivalAppointment] = useState(null);
  const [isHandlingLate, setIsHandlingLate] = useState(false);
  const [daySummaryDate, setDaySummaryDate] = useState(null);
  const [newDate, setNewDate] = useState(formatDateString(new Date()));

  const fetchAppointments = useCallback(async ({ signal } = {}) => {
    try {
      const data = await getAppointments({ signal });
      if (!signal?.aborted) {
        setAppointments(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) return;
      console.error('Error fetching appointments:', err);
    }
  }, []);

  const fetchServices = useCallback(async ({ signal } = {}) => {
    try {
      const data = await getServices({ signal });
      if (!signal?.aborted) {
        const sList = Array.isArray(data) ? data : [];
        setServices(sList);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) return;
      console.error('Error fetching services:', err);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        Promise.all([
          fetchAppointments({ signal: controller.signal }),
          fetchServices({ signal: controller.signal }),
        ]);
      }
    });
    return () => {
      controller.abort();
    };
  }, [fetchAppointments, fetchServices]);

  const prevMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };
  const nextMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const prevWeek = () => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() - 7);
      return next;
    });
  };
  const nextWeek = () => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() + 7);
      return next;
    });
  };

  const prevDay = () => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() - 1);
      return next;
    });
  };
  const nextDay = () => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() + 1);
      return next;
    });
  };

  const getMondayOfWeek = (d) => {
    const date = new Date(d);
    const day = date.getDay(); // 0 = Sun, 1 = Mon ...
    const diff = day === 0 ? -6 : 1 - day;
    date.setDate(date.getDate() + diff);
    return date;
  };

  const getHeaderTitle = () => {
    if (viewMode === 'month') {
      return currentDate
        .toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        .toUpperCase();
    }
    if (viewMode === 'week') {
      const startOfWeek = getMondayOfWeek(currentDate);
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);
      const startMonth = startOfWeek.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
      const endMonth = endOfWeek.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
      const year = endOfWeek.getFullYear();
      if (startMonth === endMonth) {
        return `${startMonth} ${startOfWeek.getDate()}–${endOfWeek.getDate()}, ${year}`;
      }
      return `${startMonth} ${startOfWeek.getDate()} – ${endMonth} ${endOfWeek.getDate()}, ${year}`;
    }
    return currentDate
      .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
      .toUpperCase();
  };

  const handlePrev = () => {
    if (viewMode === 'month') prevMonth();
    else if (viewMode === 'week') prevWeek();
    else prevDay();
  };

  const handleNext = () => {
    if (viewMode === 'month') nextMonth();
    else if (viewMode === 'week') nextWeek();
    else nextDay();
  };

  const openNewAppointmentForDate = (dateObj) => {
    const formatted = formatDateString(dateObj);
    setNewDate(formatted);
    setShowAddModal(true);
  };

  const handleUpdateStatus = async (appointmentId, status, cancellationReason = null, extraPayload = {}) => {
    try {
      await updateAppointmentStatus(appointmentId, status, cancellationReason, extraPayload);
      showToast(`Appointment marked as ${status}.`, 'success');
      if (selectedAppointment && selectedAppointment.id === appointmentId) {
        setSelectedAppointment((prev) => (prev ? { ...prev, status, cancellation_reason: cancellationReason } : null));
      }
      await fetchAppointments();
      if (refreshNotifications) refreshNotifications();
    } catch (err) {
      showToast(err.message || 'Failed to update status.', 'error');
    }
  };

  const appointmentsByDate = useMemo(() => {
    const map = {};
    appointments.forEach((app) => {
      const dateKey = app.appointment_date ? String(app.appointment_date).split('T')[0] : '';
      if (dateKey) {
        if (!map[dateKey]) map[dateKey] = [];
        map[dateKey].push(app);
      }
    });
    return map;
  }, [appointments]);

  const monthMatrix = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const cells = [];

    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const dateObj = new Date(year, month - 1, d);
      cells.push({
        dayNumber: d,
        dateObj,
        dateString: formatDateString(dateObj),
        isCurrentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      cells.push({
        dayNumber: d,
        dateObj,
        dateString: formatDateString(dateObj),
        isCurrentMonth: true,
      });
    }

    let nextMonthDay = 1;
    while (cells.length % 7 !== 0 || cells.length < 35) {
      const dateObj = new Date(year, month + 1, nextMonthDay);
      cells.push({
        dayNumber: nextMonthDay,
        dateObj,
        dateString: formatDateString(dateObj),
        isCurrentMonth: false,
      });
      nextMonthDay++;
    }

    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }
    return weeks;
  }, [currentDate]);

  const weekDays = useMemo(() => {
    const startOfWeek = getMondayOfWeek(currentDate);
    const dayLabels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      days.push({
        dateObj: d,
        dateString: formatDateString(d),
        dayName: dayLabels[i],
        dayNumber: d.getDate(),
      });
    }
    return days;
  }, [currentDate]);

  const isToday = (dateObj) => {
    const today = new Date();
    return (
      dateObj.getDate() === today.getDate() &&
      dateObj.getMonth() === today.getMonth() &&
      dateObj.getFullYear() === today.getFullYear()
    );
  };

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[#f3f8f7] gap-3.75 p-4 md:px-5 md:py-3.75 overflow-x-hidden"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* ── Top Controls Row: Day/Week/Month Tabs & + New appointment (Figma 1305:20008) ── */}
      <div className="w-full flex items-center justify-between gap-3">
        {/* Segmented Calendar Tab Switcher (Figma 1308:20151) */}
        <div className="bg-[#e0eeeb] flex items-center p-1.25 rounded-lg shrink-0">
          {['day', 'week', 'month'].map((mode) => {
            const isActive = viewMode === mode;
            const label = mode.charAt(0).toUpperCase() + mode.slice(1);
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`h-9 px-3 py-1.25 rounded-md text-[12px] font-medium leading-4 transition-all cursor-pointer select-none ${
                  isActive
                    ? 'bg-white text-[#1a8a7a] shadow-[0px_1px_2.5px_rgba(36,75,71,0.13)]'
                    : 'text-[#7d9290] hover:text-[#102f2e]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* + New appointment Button (Figma 1302:18924) */}
        <button
          type="button"
          onClick={() => {
            setNewDate(formatDateString(currentDate));
            setShowAddModal(true);
          }}
          style={{
            backgroundImage: 'linear-gradient(167.56deg, rgb(22, 133, 128) 0%, rgb(85, 198, 194) 100%)',
          }}
          className="border border-[#218f8a] shadow-[0px_6px_8px_rgba(36,140,135,0.18)] flex items-center gap-2 h-11 px-4 rounded-[10px] text-white text-[14px] font-bold leading-5 hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer shrink-0"
        >
          <Plus size={18} weight="bold" color="white" />
          <span>New appointment</span>
        </button>
      </div>

      {/* ── Calendar Card Container (Figma 1308:20160) ── */}
      <div className="w-full flex-1 bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col overflow-hidden">
        {/* Card Header: ‹ AUG 24–30, 2025 › (Figma 1308:20161) */}
        <div className="border-b border-[#e8f0ef] flex h-13.75 items-center justify-between px-4.5 shrink-0 w-full">
          <button
            type="button"
            onClick={handlePrev}
            title="Previous"
            className="bg-white border border-[#dfebe9] rounded-lg size-7 flex items-center justify-center text-[#52716f] text-[16px] leading-none hover:bg-[#f3f8f7] transition-colors cursor-pointer"
          >
            ‹
          </button>

          <span className="text-[#102f2e] text-[14px] font-bold leading-5 tracking-[0.01em]">
            {getHeaderTitle()}
          </span>

          <button
            type="button"
            onClick={handleNext}
            title="Next"
            className="bg-white border border-[#dfebe9] rounded-lg size-7 flex items-center justify-center text-[#52716f] text-[16px] leading-none hover:bg-[#f3f8f7] transition-colors cursor-pointer"
          >
            ›
          </button>
        </div>

        {/* ── WEEK VIEW: 08:00 to 19:00 Grid (Figma 1308:20170) ── */}
        {viewMode === 'week' && (
          <div className="w-full overflow-x-auto flex-1">
            <div className="min-w-205 w-full flex flex-col">
              {/* Day Column Headers (MON 24 .. SUN 30) */}
              <div className="grid grid-cols-[62px_repeat(7,minmax(110px,1fr))] border-b border-[#edf2f1] h-8.5">
                <div className="border-r border-[#edf2f1]" />
                {weekDays.map((wd, idx) => {
                  const dayIsToday = isToday(wd.dateObj);
                  return (
                    <div
                      key={wd.dateString}
                      className={`flex items-center justify-center h-8.5 ${
                        idx < 6 ? 'border-r border-[#edf2f1]' : ''
                      }`}
                    >
                      <span
                        className={`text-[10px] leading-4 ${
                          dayIsToday ? 'text-[#1a8a7a] font-bold' : 'text-[#7d9290] font-normal'
                        }`}
                      >
                        {wd.dayName} {wd.dayNumber}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Hourly Time Slots (08:00 to 19:00) */}
              <div className="flex flex-col w-full">
                {TIME_SLOTS.map((slot, sIdx) => {
                  const slotHourPrefix = slot.value.slice(0, 2);
                  const isLastSlot = sIdx === TIME_SLOTS.length - 1;
                  return (
                    <div
                      key={slot.value}
                      className={`grid grid-cols-[62px_repeat(7,minmax(110px,1fr))] min-h-14.5 ${
                        !isLastSlot ? 'border-b border-[#edf2f1]/60' : ''
                      }`}
                    >
                      {/* Time Label Column */}
                      <div className="border-r border-[#edf2f1] flex items-start justify-center pt-2.5 select-none">
                        <span className="text-[#7d9290] text-[12px] font-normal leading-4">
                          {slot.figmaLabel}
                        </span>
                      </div>

                      {/* 7 Day Cells for this hour */}
                      {weekDays.map((wd, dIdx) => {
                        const dayApps = appointmentsByDate[wd.dateString] || [];
                        const slotApps = dayApps.filter((a) => {
                          if (!a.appointment_time) return false;
                          return String(a.appointment_time).padStart(5, '0').startsWith(slotHourPrefix);
                        });

                        return (
                          <div
                            key={`${wd.dateString}-${slot.value}`}
                            onClick={() => {
                              if (slotApps.length === 0) {
                                openNewAppointmentForDate(wd.dateObj, slot.value);
                              }
                            }}
                            className={`p-1.25 flex flex-col gap-1 transition-colors ${
                              dIdx < 6 ? 'border-r border-[#edf2f1]' : ''
                            } ${slotApps.length === 0 ? 'hover:bg-[#f8fbfa] cursor-pointer' : ''}`}
                          >
                            {slotApps.map((app) => {
                              const theme = getStatusTheme(app.status);
                              const patientName = app.patient?.full_name || 'Walk-in Patient';
                              const serviceName = app.service?.service_name || 'Consultation';
                              return (
                                <button
                                  key={app.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedAppointment(app);
                                  }}
                                  style={{
                                    backgroundColor: theme.bg,
                                    borderLeftColor: theme.border,
                                  }}
                                  className="w-full min-h-9 border-l-[2.67px] border-solid rounded-md p-1.75 flex flex-col items-start justify-center gap-0.5 text-left hover:opacity-90 transition-opacity cursor-pointer overflow-hidden"
                                >
                                  <span
                                    className="text-[12px] font-medium leading-3.75 truncate max-w-full"
                                    style={{ color: theme.text }}
                                  >
                                    {patientName}
                                  </span>
                                  <span
                                    className="text-[8px] font-normal leading-2.5 truncate max-w-full"
                                    style={{ color: theme.text }}
                                  >
                                    {serviceName}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── DAY VIEW ── */}
        {viewMode === 'day' && (
          <div className="w-full flex flex-col flex-1">
            {TIME_SLOTS.map((slot, index) => {
              const isLast = index === TIME_SLOTS.length - 1;
              const dayStr = formatDateString(currentDate);
              const dayApps = appointmentsByDate[dayStr] || [];
              const slotHourPrefix = slot.value.slice(0, 2);
              const slotApps = dayApps.filter((a) => {
                if (!a.appointment_time) return false;
                return String(a.appointment_time).padStart(5, '0').startsWith(slotHourPrefix);
              });

              return (
                <div
                  key={slot.value}
                  onClick={() => {
                    if (slotApps.length === 0) {
                      openNewAppointmentForDate(currentDate, slot.value);
                    }
                  }}
                  className={`w-full flex items-stretch min-h-14.5 ${
                    !isLast ? 'border-b border-[#edf2f1]' : ''
                  } ${slotApps.length === 0 ? 'hover:bg-[#f8fbfa] cursor-pointer' : ''}`}
                >
                  <div className="w-15.5 border-r border-[#edf2f1] flex items-start justify-center pt-2.5 shrink-0">
                    <span className="text-[#7d9290] text-[12px] leading-4">
                      {slot.figmaLabel}
                    </span>
                  </div>
                  <div className="flex-1 p-1.5 flex flex-col gap-1.5">
                    {slotApps.map((app) => {
                      const theme = getStatusTheme(app.status);
                      const patientName = app.patient?.full_name || 'Walk-in Patient';
                      const serviceName = app.service?.service_name || 'Consultation';
                      return (
                        <button
                          key={app.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAppointment(app);
                          }}
                          style={{
                            backgroundColor: theme.bg,
                            borderLeftColor: theme.border,
                          }}
                          className="w-full min-h-10 border-l-[3px] border-solid rounded-md px-2.5 py-1.75 flex flex-col items-start justify-center gap-0.5 text-left hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          <span
                            className="text-[12px] font-medium leading-4 truncate max-w-full"
                            style={{ color: theme.text }}
                          >
                            {patientName}
                          </span>
                          <span
                            className="text-[10px] font-normal leading-3 truncate max-w-full"
                            style={{ color: theme.text }}
                          >
                            {serviceName} · {formatTime(app.appointment_time)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── MONTH VIEW ── */}
        {viewMode === 'month' && (
          <div className="w-full overflow-x-auto flex-1">
            <div className="min-w-180 w-full flex flex-col">
              <div className="w-full grid grid-cols-7 border-b border-[#edf2f1] h-8.5">
                {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((dayName, idx) => (
                  <div
                    key={dayName}
                    className={`flex items-center justify-center ${
                      idx < 6 ? 'border-r border-[#edf2f1]' : ''
                    }`}
                  >
                    <span className="text-[#7d9290] text-[10px] leading-4">
                      {dayName}
                    </span>
                  </div>
                ))}
              </div>

              <div className="w-full flex flex-col">
                {monthMatrix.map((week, wIdx) => (
                  <div key={wIdx} className="w-full grid grid-cols-7">
                    {week.map((cell, cIdx) => {
                      const cellApps = appointmentsByDate[cell.dateString] || [];
                      const maxVisible = 3;
                      const visibleApps = cellApps.slice(0, maxVisible);
                      const remainingCount = cellApps.length - maxVisible;
                      const cellIsToday = isToday(cell.dateObj);

                      return (
                        <div
                          key={cell.dateString}
                          className={`min-h-27.5 p-1.5 flex flex-col items-start group ${
                            cIdx < 6 ? 'border-r border-[#edf2f1]' : ''
                          } ${wIdx < monthMatrix.length - 1 ? 'border-b border-[#edf2f1]' : ''} ${
                            !cell.isCurrentMonth ? 'bg-[#fafcfb]' : 'bg-white'
                          }`}
                        >
                          <div className="w-full flex justify-between items-center pb-1">
                            <span
                              className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full ${
                                cellIsToday
                                  ? 'bg-[#1a8a7a] text-white'
                                  : cell.isCurrentMonth
                                  ? 'text-[#315451]'
                                  : 'text-[#b5c5b9]'
                              }`}
                            >
                              {cell.dayNumber}
                            </span>

                            <button
                              type="button"
                              onClick={() => openNewAppointmentForDate(cell.dateObj)}
                              className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-[#f3f8f7] text-[#7d9290] hover:text-[#102f2e] rounded transition-opacity cursor-pointer"
                              title={`Book appointment on ${cell.dateString}`}
                            >
                              <Plus size={12} weight="bold" />
                            </button>
                          </div>

                          <div className="w-full flex flex-col gap-1 pt-0.5">
                            {visibleApps.map((app) => {
                              const theme = getStatusTheme(app.status);
                              const patientName = app.patient?.full_name || 'Walk-in Patient';
                              return (
                                <button
                                  key={app.id}
                                  type="button"
                                  onClick={() => setSelectedAppointment(app)}
                                  style={{
                                    backgroundColor: theme.bg,
                                    borderLeftColor: theme.border,
                                  }}
                                  className="w-full border-l-[2.5px] border-solid rounded-sm px-1.5 py-0.75 text-left truncate hover:opacity-90 transition-opacity cursor-pointer"
                                >
                                  <span
                                    className="text-[10px] font-medium leading-3.5 truncate block"
                                    style={{ color: theme.text }}
                                  >
                                    {patientName}
                                  </span>
                                </button>
                              );
                            })}

                            {remainingCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setDaySummaryDate(cell.dateObj)}
                                className="flex items-center gap-1 px-1 py-0.5 rounded text-left hover:bg-[#f3f8f7] transition-colors cursor-pointer"
                              >
                                <CaretRight size={10} color="#7d9290" weight="bold" />
                                <span className="text-[#7d9290] text-[10px] font-medium">
                                  {remainingCount} more
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── APPOINTMENT DETAILS MODAL ── */}
      {selectedAppointment && (
        <AppointmentDetailsModal
          appointment={selectedAppointment}
          isOpen={!!selectedAppointment}
          onClose={() => setSelectedAppointment(null)}
          onApprove={() => {
            handleUpdateStatus(selectedAppointment.id, 'Approved');
            setSelectedAppointment(null);
          }}
          onCheckIn={() => {
            if (selectedAppointment.status === 'Serving') {
              handleUpdateStatus(selectedAppointment.id, 'Completed');
              setSelectedAppointment(null);
            } else if (isAppointmentLate(selectedAppointment) && selectedAppointment.status !== 'Completed') {
              setLateArrivalAppointment(selectedAppointment);
            } else {
              handleUpdateStatus(selectedAppointment.id, 'Serving');
              setSelectedAppointment(null);
            }
          }}
          onReschedule={() => {
            showToast('Select a date on the calendar to reschedule.', 'info');
            setSelectedAppointment(null);
          }}
          onCancel={(app) => {
            setCancellingAppointment(app || selectedAppointment);
          }}
        />
      )}

      {/* ── CANCEL APPOINTMENT CONFIRMATION MODAL ── */}
      {cancellingAppointment && (
        <CancelAppointmentModal
          appointment={cancellingAppointment}
          isOpen={!!cancellingAppointment}
          onClose={() => setCancellingAppointment(null)}
          isSubmitting={isCancelling}
          onConfirm={async (app, reason) => {
            setIsCancelling(true);
            try {
              await handleUpdateStatus(app.id, 'Cancelled', reason);
              setCancellingAppointment(null);
              setSelectedAppointment(null);
            } finally {
              setIsCancelling(false);
            }
          }}
        />
      )}

      {/* ── LATE ARRIVAL CONFIRMATION MODAL ── */}
      {lateArrivalAppointment && (
        <LateArrivalModal
          appointment={lateArrivalAppointment}
          isOpen={!!lateArrivalAppointment}
          onClose={() => setLateArrivalAppointment(null)}
          isSubmitting={isHandlingLate}
          onMoveToEndOfQueue={async (app) => {
            setIsHandlingLate(true);
            try {
              await handleUpdateStatus(app.id, 'Approved', null, { move_to_end_of_queue: true });
              showToast(`${app.patient?.full_name || 'Patient'} moved to end of queue.`, 'success');
              setLateArrivalAppointment(null);
              setSelectedAppointment(null);
            } finally {
              setIsHandlingLate(false);
            }
          }}
          onPromptReschedule={async (app) => {
            setIsHandlingLate(true);
            try {
              await handleUpdateStatus(app.id, 'Cancelled', 'Late arrival - prompt reschedule');
              showToast('Patient prompted to reschedule and notified.', 'info');
              setLateArrivalAppointment(null);
              setSelectedAppointment(null);
            } finally {
              setIsHandlingLate(false);
            }
          }}
        />
      )}

      {/* ── DAY APPOINTMENTS SUMMARY MODAL ── */}
      {daySummaryDate && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 bg-[#0E3F39] text-white flex justify-between items-center">
              <div>
                <h3 className="text-sm font-bold">
                  {daySummaryDate.toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </h3>
                <p className="text-xs text-emerald-200">
                  {(appointmentsByDate[formatDateString(daySummaryDate)] || []).length} scheduled appointments
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDaySummaryDate(null)}
                className="p-1 text-white/80 hover:text-white rounded-full transition-colors cursor-pointer"
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            <div className="p-4 max-h-100 overflow-y-auto space-y-2">
              {(appointmentsByDate[formatDateString(daySummaryDate)] || []).map((app) => {
                const theme = getStatusTheme(app.status);
                return (
                  <div
                    key={app.id}
                    onClick={() => {
                      setDaySummaryDate(null);
                      setSelectedAppointment(app);
                    }}
                    style={{ backgroundColor: theme.bg, borderLeftColor: theme.border }}
                    className="p-3 rounded-xl border-l-4 hover:shadow-sm transition-all cursor-pointer flex justify-between items-center"
                  >
                    <div>
                      <span className="text-xs font-bold" style={{ color: theme.text }}>
                        {app.patient?.full_name}
                      </span>
                      <p className="text-[11px] mt-0.5" style={{ color: theme.text }}>
                        {app.service?.service_name} · {formatTime(app.appointment_time)}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/80" style={{ color: theme.text }}>
                      {app.status}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="p-3 border-t border-slate-100 bg-slate-50 flex justify-between items-center">
              <button
                type="button"
                onClick={() => {
                  setCurrentDate(daySummaryDate);
                  setViewMode('day');
                  setDaySummaryDate(null);
                }}
                className="text-xs font-bold text-[#0E3F39] hover:underline cursor-pointer"
              >
                Open in Day View
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = daySummaryDate;
                  setDaySummaryDate(null);
                  openNewAppointmentForDate(target);
                }}
                className="px-3 py-1.5 bg-[#1a8a7a] text-white text-xs font-bold rounded-lg shadow-sm hover:opacity-90 transition-opacity cursor-pointer"
              >
                + New appointment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── NEW APPOINTMENT MODAL (Figma 1566:22043, 1563:21963, 1563:22041, 1582:20687) ── */}
      <CreateAppointmentModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        services={services}
        existingAppointments={appointments}
        initialDate={newDate || currentDate}
        onCreated={async () => {
          await fetchAppointments();
          if (refreshNotifications) refreshNotifications();
        }}
        onCheckCalendar={(bookedDateKey) => {
          if (bookedDateKey) {
            setCurrentDate(new Date(`${bookedDateKey}T09:00:00`));
          }
        }}
      />
    </div>
  );
}
