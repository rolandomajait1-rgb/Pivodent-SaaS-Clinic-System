/**
 * Utility to check if an appointment is late for today's schedule.
 */
export const isAppointmentLate = (appointment, gracePeriodMinutes = 10) => {
  if (!appointment) return false;
  try {
    const rawDate = appointment.appointment_date || appointment.date;
    const rawTime = appointment.appointment_time || appointment.time;
    if (!rawDate || !rawTime) return false;
    const dateStr = String(rawDate).split('T')[0];
    const timeStr = String(rawTime).slice(0, 8);
    const appDateTime = new Date(`${dateStr}T${timeStr}`);
    if (isNaN(appDateTime.getTime())) return false;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (dateStr < todayStr) return true;
    if (dateStr > todayStr) return false;
    const diffMinutes = (now.getTime() - appDateTime.getTime()) / (1000 * 60);
    return diffMinutes > gracePeriodMinutes;
  } catch {
    return false;
  }
};
