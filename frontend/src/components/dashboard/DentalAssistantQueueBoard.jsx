import { useMemo, useState } from 'react';
import assets from '../../assets';
import { isAppointmentLate } from '../../utils/appointmentUtils';

function formatAppointmentTime12h(rawTime) {
  if (!rawTime) return '9:00 am';
  const parts = String(rawTime).split(':');
  const h = parseInt(parts[0], 10);
  if (Number.isNaN(h)) return String(rawTime);
  const m = (parts[1] || '00').slice(0, 2);
  const ampm = h >= 12 ? 'pm' : 'am';
  const displayH = h % 12 || 12;
  return `${displayH}:${m} ${ampm}`;
}

function formatAppointmentTimeUpper(rawTime) {
  return formatAppointmentTime12h(rawTime).toUpperCase();
}

function getColumnKey(rawStatus) {
  const s = String(rawStatus || '').toLowerCase();
  if (s === 'completed') return 'completed';
  if (s === 'serving' || s === 'in_progress' || s === 'in progress') return 'in_progress';
  if (s === 'waiting' || s === 'checked_in') return 'waiting';
  if (s === 'cancelled' || s === 'no show' || s === 'no_show' || s === 'rejected') return null;
  return 'scheduled';
}

const COLUMNS = [
  { key: 'scheduled', title: 'Scheduled' },
  { key: 'waiting', title: 'Waiting' },
  { key: 'in_progress', title: 'In Progress' },
  { key: 'completed', title: 'Completed' },
];

export default function DentalAssistantQueueBoard({
  todayAppointments = [],
  stats = {},
  onUpdateStatus,
  onSelectAppointment,
  onOpenLateArrival,
  onConfirmNoShow,
  resultModal,
  onCloseResultModal,
}) {
  const [busyId, setBusyId] = useState(null);
  const [noShowTarget, setNoShowTarget] = useState(null);
  const [isConfirmingNoShow, setIsConfirmingNoShow] = useState(false);

  const grouped = useMemo(() => {
    const buckets = {
      scheduled: [],
      waiting: [],
      in_progress: [],
      completed: [],
    };
    (todayAppointments || []).forEach((app) => {
      const col = getColumnKey(app?.status);
      if (col && buckets[col]) {
        buckets[col].push(app);
      }
    });
    return buckets;
  }, [todayAppointments]);

  const totalToday =
    stats.totalAppointmentsToday ??
    (grouped.scheduled.length +
      grouped.waiting.length +
      grouped.in_progress.length +
      grouped.completed.length);
  const completedToday = stats.completedToday ?? grouped.completed.length;
  const remainingToday =
    stats.remainingToday ??
    Math.max(0, grouped.scheduled.length + grouped.waiting.length + grouped.in_progress.length);
  const completionRate = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;

  const handleTransition = async (app, nextStatus) => {
    if (!app?.id || busyId === app.id) return;
    setBusyId(app.id);
    try {
      await onUpdateStatus(app, nextStatus);
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveForward = (app, colKey) => {
    if (colKey === 'scheduled') {
      if (isAppointmentLate(app)) {
        if (onOpenLateArrival) {
          onOpenLateArrival(app);
          return;
        }
      }
      handleTransition(app, 'Waiting');
      return;
    }
    if (colKey === 'waiting') {
      handleTransition(app, 'Serving');
      return;
    }
    if (colKey === 'in_progress') {
      handleTransition(app, 'Completed');
    }
  };

  const handleMoveBack = (app, colKey) => {
    if (colKey === 'waiting') {
      handleTransition(app, 'Approved');
      return;
    }
    if (colKey === 'in_progress') {
      handleTransition(app, 'Waiting');
      return;
    }
    if (colKey === 'completed') {
      handleTransition(app, 'Serving');
    }
  };

  const handleExecuteNoShow = async () => {
    if (!noShowTarget?.id || isConfirmingNoShow) return;
    setIsConfirmingNoShow(true);
    try {
      await onConfirmNoShow(noShowTarget);
      setNoShowTarget(null);
    } finally {
      setIsConfirmingNoShow(false);
    }
  };

  return (
    <div className="w-full flex flex-col gap-[15px] flex-1" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      {/* Top 2 KPI Cards (Figma 1875:27251) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-[15px]">
        {/* Card 1: Today's Patient */}
        <div className="bg-white rounded-[10px] p-[15px] shadow-[0px_1px_4px_0px_rgba(33,33,33,0.03)] flex items-start gap-[10px] min-h-[100px]">
          <div className="bg-[#daf3f0] rounded-[9px] size-[34px] flex items-center justify-center shrink-0">
            <img
              src={assets.figmaAssistantPatients}
              alt="Today’s Patient"
              className="size-[19px] object-contain"
            />
          </div>
          <div className="flex flex-col gap-[6px] min-w-0 flex-1">
            <div className="flex flex-col items-start">
              <span className="text-[#7d9290] text-[14px] font-medium leading-[20px] px-[5px]">
                Today’s Patient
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

        {/* Card 2: Completed */}
        <div className="bg-white rounded-[10px] p-[15px] shadow-[0px_1px_4px_0px_rgba(33,33,33,0.03)] flex items-start gap-[10px] min-h-[100px]">
          <div className="bg-[#e1f5e9] rounded-[9px] size-[34px] flex items-center justify-center shrink-0">
            <img
              src={assets.figmaAssistantCompleted}
              alt="Completed"
              className="size-[18px] object-contain"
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

      {/* 4-Column Kanban QueueBoard (Figma 1897:31263) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[12px] w-full flex-1 items-stretch">
        {COLUMNS.map((col) => {
          const items = grouped[col.key];
          return (
            <div
              key={col.key}
              className="bg-[#edf5f4] border border-[#e0ebe9] rounded-[13px] p-[10px] min-h-[420px] flex flex-col gap-[8px]"
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-[4px] py-[5px]">
                <span className="text-[#315451] text-[12px] font-bold leading-[16px]">
                  {col.title}
                </span>
                <span className="bg-white min-w-[20px] px-[6px] py-[2px] rounded-[8px] text-[#476865] text-[10px] font-black leading-[15px] text-center">
                  {items.length}
                </span>
              </div>

              {/* Column Cards */}
              {items.length === 0 ? (
                <div className="flex-1 flex items-center justify-center px-3 py-8 text-center">
                  <p className="text-[11px] text-[#8ca09e]">No patients in {col.title.toLowerCase()}</p>
                </div>
              ) : (
                <div className="flex flex-col gap-[8px]">
                  {items.map((app) => {
                    const patientName = app.patient?.full_name || app.patient_name || 'Patient';
                    const duration = app.service?.duration_minutes || 30;
                    const timeText = `${formatAppointmentTime12h(app.appointment_time)} · ${duration} min`;
                    const isLate = col.key === 'scheduled' && isAppointmentLate(app);
                    const isRescheduled =
                      col.key === 'scheduled' &&
                      String(app.staff_notes || '').toLowerCase().includes('moved to end of queue');
                    const isBusy = busyId === app.id;

                    return (
                      <div
                        key={app.id}
                        className="bg-white border border-[#dae8e6] rounded-[10px] px-[12px] py-[10px] shadow-[0px_3px_4px_rgba(23,76,72,0.03)] flex flex-col"
                      >
                        {/* Top metadata row: Time + optional LATE / Re-scheduled badge */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#1a8a7a] text-[10px] font-normal leading-[14px] truncate">
                            {timeText}
                          </span>

                          {isLate && (
                            <button
                              type="button"
                              onClick={() => onOpenLateArrival && onOpenLateArrival(app)}
                              className="inline-flex items-center gap-[3px] text-[#d97706] hover:text-[#b45309] text-[9px] font-bold leading-[12px] tracking-[0.3px] cursor-pointer shrink-0"
                              title="Handle late arrival"
                            >
                              <span className="inline-flex items-center justify-center size-[13px] rounded-full border border-[#d97706] text-[9px] leading-none font-bold">
                                !
                              </span>
                              <span>LATE</span>
                            </button>
                          )}

                          {!isLate && isRescheduled && (
                            <span className="text-[#1a8a7a] bg-[#eaf6f4] px-[5px] py-[1px] rounded-[4px] text-[8.5px] font-semibold leading-[12px] shrink-0">
                              Re-scheduled Time
                            </span>
                          )}
                        </div>

                        {/* Patient Name */}
                        <button
                          type="button"
                          onClick={() => onSelectAppointment && onSelectAppointment(app)}
                          className="text-left pt-[6px] text-[#294e4b] hover:text-[#104645] text-[12px] font-medium leading-[16px] truncate cursor-pointer"
                        >
                          {patientName}
                        </button>

                        {/* Action Buttons */}
                        <div className="flex gap-[5px] pt-[10px]">
                          {col.key === 'scheduled' ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setNoShowTarget(app)}
                                className="flex-1 bg-[#fff1f1] hover:bg-[#ffe4e4] border border-[#e7d8d8] text-[#782b2b] text-[10px] font-normal leading-[16px] px-[5px] py-[2px] rounded-[6px] text-center transition-colors cursor-pointer disabled:opacity-50"
                              >
                                No-show
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleMoveForward(app, col.key)}
                                className="flex-1 bg-[#f5faf9] hover:bg-[#e5f3f1] border border-[#d8e7e5] text-[#2b7872] text-[10px] font-normal leading-[16px] px-[5px] py-[2px] rounded-[6px] text-center transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {isBusy ? 'Moving...' : 'Move forward'}
                              </button>
                            </>
                          ) : col.key === 'completed' ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleMoveBack(app, col.key)}
                                className="flex-1 bg-[#f5faf9] hover:bg-[#e5f3f1] border border-[#d8e7e5] text-[#2b7872] text-[10px] font-normal leading-[16px] px-[5px] py-[2px] rounded-[6px] text-center transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {isBusy ? 'Moving...' : 'Back'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectAppointment && onSelectAppointment(app)}
                                className="flex-1 bg-[#f5faf9] hover:bg-[#e5f3f1] border border-[#d8e7e5] text-[#2b7872] text-[10px] font-normal leading-[16px] px-[5px] py-[2px] rounded-[6px] text-center transition-colors cursor-pointer"
                              >
                                View
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleMoveBack(app, col.key)}
                                className="flex-1 bg-[#f5faf9] hover:bg-[#e5f3f1] border border-[#d8e7e5] text-[#2b7872] text-[10px] font-normal leading-[16px] px-[5px] py-[2px] rounded-[6px] text-center transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Back
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleMoveForward(app, col.key)}
                                className="flex-1 bg-[#f5faf9] hover:bg-[#e5f3f1] border border-[#d8e7e5] text-[#2b7872] text-[10px] font-normal leading-[16px] px-[5px] py-[2px] rounded-[6px] text-center transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {isBusy ? 'Moving...' : 'Move forward'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── MARK AS NO-SHOW CONFIRMATION MODAL (Figma 1904:32700) ── */}
      {noShowTarget && (
        <div
          className="fixed inset-0 z-50 bg-[rgba(40,54,52,0.55)] backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => !isConfirmingNoShow && setNoShowTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-[20px] w-full max-w-[524px] p-[32px] shadow-[0_24px_60px_rgba(16,47,46,0.25)] relative"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-[16px]">
                <div className="size-[52px] rounded-full bg-[#fdeceb] flex items-center justify-center shrink-0 text-[#c9574d]">
                  <span className="material-symbols-outlined text-[24px]">warning</span>
                </div>
                <div>
                  <h3 className="text-[#104645] text-[20px] font-bold leading-[26px]">
                    Mark as No-show?
                  </h3>
                  <p className="text-[#7d9290] text-[13px] font-medium leading-[20px] mt-0.5">
                    {noShowTarget.patient?.full_name || noShowTarget.patient_name || 'Patient'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isConfirmingNoShow}
                onClick={() => setNoShowTarget(null)}
                className="text-[#7d9290] hover:text-[#104645] p-1 cursor-pointer transition-colors"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[22px]">close</span>
              </button>
            </div>

            {/* Body */}
            <p className="text-[#315451] text-[14px] leading-[21px] mt-[24px]">
              Are you sure you want to mark{' '}
              <strong className="font-semibold text-[#104645]">
                {noShowTarget.patient?.full_name || noShowTarget.patient_name || 'this patient'}
              </strong>{' '}
              as a no-show for their{' '}
              <strong className="font-semibold text-[#104645]">
                {formatAppointmentTimeUpper(noShowTarget.appointment_time)}
              </strong>{' '}
              appointment?
            </p>

            {/* Warning Notice Box */}
            <div className="mt-[16px] bg-[#fdf3f2] border border-[#f5dcd9] rounded-[12px] px-[16px] py-[14px] text-[#9b443d] text-[13px] leading-[19px]">
              This action will update the appointment status and send a reminder to the patient.
            </div>

            {/* Footer Buttons */}
            <div className="mt-[22px] grid grid-cols-2 gap-[12px]">
              <button
                type="button"
                disabled={isConfirmingNoShow}
                onClick={() => setNoShowTarget(null)}
                className="h-[48px] rounded-[12px] border border-[#d9e5e3] bg-white hover:bg-[#f4f8f7] text-[#315451] text-[14px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isConfirmingNoShow}
                onClick={handleExecuteNoShow}
                className="h-[48px] rounded-[12px] bg-[#c9574d] hover:bg-[#b5483f] text-white text-[14px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isConfirmingNoShow ? 'Updating...' : 'Confirm no-show'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUCCESS FEEDBACK MODALS (Figma 1908:32730, 1904:31727, 1904:31970) ── */}
      {resultModal && (
        <div
          className="fixed inset-0 z-50 bg-[rgba(40,54,52,0.55)] backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={onCloseResultModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-[20px] w-full max-w-[524px] px-[36px] py-[32px] shadow-[0_24px_60px_rgba(16,47,46,0.25)] text-center flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Circle Check Icon */}
            <div
              className={`size-[60px] rounded-full flex items-center justify-center mb-[18px] ${
                resultModal.type === 'reschedule_sent'
                  ? 'bg-[#e8f1ff] text-[#2563eb]'
                  : 'bg-[#dff5ee] text-[#1a8a7a]'
              }`}
            >
              <span className="material-symbols-outlined text-[28px]">check</span>
            </div>

            <h3 className="text-[#104645] text-[20px] font-bold leading-[28px]">
              {resultModal.type === 'no_show_notified'
                ? 'Patient Notified'
                : resultModal.type === 'moved_to_end'
                ? 'Moved to End of Queue'
                : 'Message Sent'}
            </h3>

            <p className="text-[#7d9290] text-[13.5px] leading-[20px] mt-[8px] max-w-[390px]">
              {resultModal.type === 'no_show_notified'
                ? `${resultModal.patientName} has been marked as a no-show, and a confirmation message was sent to the patient.`
                : resultModal.type === 'moved_to_end'
                ? `${resultModal.patientName} has been moved to the end of the queue. Their new scheduled time is:`
                : `A rescheduling message has been sent to ${resultModal.patientName}.`}
            </p>

            {/* Optional Callout / New Time Pill */}
            {resultModal.type === 'no_show_notified' && (
              <div className="mt-[18px] w-full max-w-[400px] bg-[#fef7e6] border border-[#f5e6c3] rounded-[12px] px-[18px] py-[14px] text-[#8c6423] text-[12.5px] leading-[18px] text-left">
                The patient was reminded not to miss future appointments and to contact the clinic in advance if they need to cancel.
              </div>
            )}

            {resultModal.type === 'moved_to_end' && (
              <div className="mt-[16px] inline-flex items-center justify-center gap-2.5 bg-[#e2f5f1] text-[#147d75] rounded-[12px] px-[28px] py-[11px] min-w-[230px]">
                <span className="material-symbols-outlined text-[20px]">schedule</span>
                <span className="text-[16px] font-bold tracking-tight">
                  {resultModal.newTime || 'End of Queue'}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={onCloseResultModal}
              className="mt-[24px] w-full max-w-[412px] h-[44px] rounded-[10px] bg-gradient-to-b from-[#0b5652] to-[#063a39] hover:from-[#094744] hover:to-[#052e2d] text-white text-[13.5px] font-semibold transition-all cursor-pointer shadow-[0_4px_12px_rgba(6,58,57,0.2)]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
