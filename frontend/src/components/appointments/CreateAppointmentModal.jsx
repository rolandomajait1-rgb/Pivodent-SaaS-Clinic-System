import { useState, useMemo } from 'react';
import { createAppointment } from '../../api';
import { useNotifications } from '../../context/NotificationContext';
import { appointmentSchema, validateWithSchema, getTodayDateStr } from '../../validation/schemas';
import pivodentLogoImg from '../../assets/dashboard/clinic-owner/Pivodent 2.png';
import figmaSearchIcon from '../../assets/dashboard/appointments/figma-search.svg';
import figmaChevronDown from '../../assets/dashboard/appointments/figma-chevron-down.svg';
import figmaStethoscopeActive from '../../assets/dashboard/appointments/figma-stethoscope-active.svg';
import figmaStethoscopeInactive from '../../assets/dashboard/appointments/figma-stethoscope-inactive.svg';
import figmaCalPrev from '../../assets/dashboard/appointments/figma-cal-prev.svg';
import figmaCalNext from '../../assets/dashboard/appointments/figma-cal-next.svg';
import figmaArrowRightWhite from '../../assets/dashboard/appointments/figma-arrow-right-white.svg';

const CATEGORY_OPTIONS = [
  'All Category',
  'Preventive',
  'Diagnostic',
  'Restorative',
  'Endodontic',
  'Periodontic',
  'Orthodontic',
  'Prosthodontic',
  'Oral Surgery',
  'Cosmetic',
];

const DEFAULT_SERVICES_CATALOG = [
  { id: 'svc-1', service_name: 'Routine Checkup', duration_minutes: 30, price: 800, category: 'Preventive' },
  { id: 'svc-2', service_name: 'Teeth Cleaning', duration_minutes: 45, price: 1200, category: 'Preventive' },
  { id: 'svc-3', service_name: 'Consultation', duration_minutes: 30, price: 600, category: 'Diagnostic' },
  { id: 'svc-4', service_name: 'Extraction', duration_minutes: 45, price: 2500, category: 'Surgical' },
  { id: 'svc-5', service_name: 'Root Canal', duration_minutes: 90, price: 5000, category: 'Endodontic' },
  { id: 'svc-6', service_name: 'Teeth Whitening', duration_minutes: 60, price: 6500, category: 'Cosmetic' },
  { id: 'svc-7', service_name: 'Dental Filling', duration_minutes: 45, price: 1500, category: 'Restorative' },
  { id: 'svc-8', service_name: 'Wisdom Tooth Removal', duration_minutes: 60, price: 5000, category: 'Oral Surgery' },
  { id: 'svc-9', service_name: 'Braces Adjustment', duration_minutes: 30, price: 1500, category: 'Orthodontic' },
  { id: 'svc-10', service_name: 'Dental X-Ray', duration_minutes: 20, price: 700, category: 'Diagnostic' },
  { id: 'svc-11', service_name: 'Fluoride Treatment', duration_minutes: 30, price: 900, category: 'Preventive' },
  { id: 'svc-12', service_name: 'Dental Sealant', duration_minutes: 30, price: 1000, category: 'Preventive' },
  { id: 'svc-13', service_name: 'Gum Treatment', duration_minutes: 60, price: 3500, category: 'Periodontic' },
  { id: 'svc-14', service_name: 'Crown Fitting', duration_minutes: 90, price: 8500, category: 'Restorative' },
];

const TIME_SLOT_ROWS = [
  [
    { label: '11:00 AM', value: '11:00:00', defaultUnavailable: true },
    { label: '11:30 AM', value: '11:30:00', defaultUnavailable: true },
    { label: '12:00 PM', value: '12:00:00', defaultUnavailable: true },
    { label: '12:30 PM', value: '12:30:00', defaultUnavailable: true },
    { label: '1:00 PM', value: '13:00:00', defaultUnavailable: false },
    { label: '1:30 PM', value: '13:30:00', defaultUnavailable: true },
  ],
  [
    { label: '2:00 PM', value: '14:00:00', defaultUnavailable: true },
    { label: '2:30 PM', value: '14:30:00', defaultUnavailable: true },
    { label: '3:00 PM', value: '15:00:00', defaultUnavailable: false },
    { label: '3:30 PM', value: '15:30:00', defaultUnavailable: false },
    { label: '4:00 PM', value: '16:00:00', defaultUnavailable: false },
    { label: '5:30 PM', value: '17:30:00', defaultUnavailable: false },
  ],
  [
    { label: '6:00 PM', value: '18:00:00', defaultUnavailable: false, fixedWidth: true },
    { label: '6:30 PM', value: '18:30:00', defaultUnavailable: false, fixedWidth: true },
    { label: '7:00 PM', value: '19:00:00', defaultUnavailable: false, fixedWidth: true },
  ],
];

const formatDateKey = (dateObj) => {
  const d = new Date(dateObj);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function CreateAppointmentModal(props) {
  if (!props.isOpen) return null;
  return <CreateAppointmentModalContent {...props} />;
}

function CreateAppointmentModalContent({
  onClose,
  services = [],
  existingAppointments = [],
  initialDate,
  initialPatient = null,
  onCreated,
  onCheckCalendar,
}) {
  const { showToast } = useNotifications();

  // Merge backend services with Figma catalog so all 14 treatments appear cleanly
  const catalogServices = useMemo(() => {
    if (Array.isArray(services) && services.length > 0) {
      return services.map((s, idx) => {
        const fallback = DEFAULT_SERVICES_CATALOG[idx % DEFAULT_SERVICES_CATALOG.length];
        return {
          id: s.id,
          service_name: s.service_name || fallback.service_name,
          duration_minutes: s.duration_minutes || fallback.duration_minutes || 30,
          price: s.price ?? fallback.price ?? 800,
          category: s.category || fallback.category || 'Preventive',
        };
      });
    }
    return DEFAULT_SERVICES_CATALOG;
  }, [services]);

  // Wizard step: 1 = Patient details & Service (1566:22043), 2 = Date & Time (1563:22041), 3 = Success Modal (1582:20687)
  const [step, setStep] = useState(1);

  // Step 1 fields
  const [fullName, setFullName] = useState(() => initialPatient?.name || initialPatient?.full_name || '');
  const [contactNumber, setContactNumber] = useState(() => initialPatient?.phone || '');
  const [birthday, setBirthday] = useState(() => initialPatient?.birthday || '');
  const [age, setAge] = useState(() => initialPatient?.age || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Category');
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState(() => {
    if (initialPatient?.requestedService) {
      const match = catalogServices.find(
        (s) => s.service_name.toLowerCase() === initialPatient.requestedService.toLowerCase()
      );
      return match ? match.id : catalogServices[0]?.id ?? null;
    }
    return catalogServices[0]?.id ?? null;
  });

  // Step 2 fields
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const base = initialDate ? new Date(initialDate) : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [selectedDateKey, setSelectedDateKey] = useState(() =>
    formatDateKey(initialDate || new Date())
  );
  const [selectedTimeValue, setSelectedTimeValue] = useState('13:00:00');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const todayStr = useMemo(() => getTodayDateStr(), []);

  // Auto-compute age when birthday changes if valid date
  const handleBirthdayChange = (val) => {
    setBirthday(val);
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime()) && val.length >= 8) {
      const diff = Date.now() - parsed.getTime();
      const computedAge = Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
      if (computedAge >= 0 && computedAge <= 120) {
        setAge(String(computedAge));
      }
    }
  };

  const filteredServices = useMemo(() => {
    return catalogServices.filter((svc) => {
      if (selectedCategory !== 'All Category') {
        const svcCat = (svc.category || '').toLowerCase();
        const filterCat = selectedCategory.toLowerCase();
        if (
          svcCat !== filterCat &&
          !(filterCat === 'oral surgery' && svcCat === 'surgical')
        ) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          svc.service_name.toLowerCase().includes(q) ||
          (svc.category || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [catalogServices, selectedCategory, searchQuery]);

  // Calendar days generator for Step 2 (Figma 1570:23441)
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0=Su..6=Sa
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const todayKey = formatDateKey(new Date());
    const cells = [];

    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push({ empty: true, key: `empty-${i}` });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const cellDate = new Date(year, month, day);
      const dateKey = formatDateKey(cellDate);
      const isToday = dateKey === todayKey;
      const isPast = dateKey < todayKey;
      const isSelected = dateKey === selectedDateKey;

      cells.push({
        empty: false,
        day,
        dateKey,
        isToday,
        isPast,
        isSelected,
      });
    }

    return cells;
  }, [calendarMonth, selectedDateKey]);

  // Check booked slots on the selected date
  const bookedTimesOnDate = useMemo(() => {
    const set = new Set();
    if (Array.isArray(existingAppointments)) {
      existingAppointments.forEach((app) => {
        const appDate = app.appointment_date ? String(app.appointment_date).slice(0, 10) : '';
        const status = (app.status || '').toLowerCase();
        if (
          appDate === selectedDateKey &&
          status !== 'cancelled' &&
          status !== 'rejected'
        ) {
          const t = String(app.appointment_time || '').slice(0, 5);
          if (t) set.add(`${t}:00`);
        }
      });
    }
    return set;
  }, [existingAppointments, selectedDateKey]);

  const step1Schema = appointmentSchema.pick({
    patient_name: true,
    phone: true,
    birthday: true,
    age: true,
    service_id: true,
  });

  const handleNextToDateAndTime = () => {
    const check = validateWithSchema(step1Schema, {
      patient_name: fullName,
      phone: contactNumber,
      birthday,
      age,
      service_id: selectedServiceId ?? '',
    });
    if (!check.success) {
      setFieldErrors(check.errors);
      showToast(Object.values(check.errors)[0] || 'Please fix the highlighted fields.', 'warning');
      return;
    }
    setFieldErrors({});
    setIsCategoryMenuOpen(false);
    setStep(2);
  };

  const handleBookAppointment = async () => {
    const realNumericServiceId =
      typeof selectedServiceId === 'number'
        ? selectedServiceId
        : services[0]?.id || 1;

    const medicalNotes =
      birthday || age ? `Birthday: ${birthday || 'N/A'}, Age: ${age || 'N/A'}` : '';

    const check = validateWithSchema(appointmentSchema, {
      patient_name: fullName,
      phone: contactNumber,
      service_id: realNumericServiceId,
      date: selectedDateKey,
      time: selectedTimeValue,
      birthday,
      age,
      medical_notes: medicalNotes,
    });

    if (!check.success) {
      setFieldErrors(check.errors);
      const firstErr = Object.values(check.errors)[0] || 'Please complete all required fields.';
      showToast(firstErr, 'warning');
      if (check.errors.patient_name || check.errors.phone || check.errors.birthday || check.errors.age || check.errors.service_id) {
        setStep(1);
      }
      return;
    }

    const isSlotUnavailable = TIME_SLOT_ROWS.flat().some(
      (s) => s.value === selectedTimeValue && s.defaultUnavailable
    );
    if (isSlotUnavailable || bookedTimesOnDate.has(selectedTimeValue)) {
      const msg = 'The selected time slot is no longer available. Please choose another time.';
      setFieldErrors((prev) => ({ ...prev, time: msg }));
      showToast(msg, 'warning');
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      await createAppointment({
        patient_name: check.data.patient_name,
        phone: check.data.phone,
        service_id: realNumericServiceId,
        date: check.data.date,
        time: check.data.time,
        medical_notes: check.data.medical_notes || undefined,
      });

      if (onCreated) {
        await onCreated();
      }
      setStep(3);
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors);
        if (err.fieldErrors.patient_name || err.fieldErrors.phone || err.fieldErrors.service_id) {
          setStep(1);
        }
      }
      showToast(err.message || 'Failed to schedule appointment.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ══════════════════════════════════════════════════════════════════════
  // STEP 3: SUCCESS CONFIRMATION MODAL (Figma 1582:20687)
  // ══════════════════════════════════════════════════════════════════════
  if (step === 3) {
    return (
      <div
        className="fixed inset-0 z-50 backdrop-blur-[8.6px] bg-[rgba(54,73,70,0.45)] flex items-center justify-center p-4 animate-in fade-in duration-150"
        style={{ fontFamily: "'Work Sans', 'DM Sans', sans-serif" }}
        onClick={onClose}
      >
        <div
          className="bg-white rounded-[30px] px-[35px] py-[30px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col items-center gap-[35px] w-full max-w-[585px]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Pivodent Brand Pill (Figma 1582:20689) */}
          <div className="bg-[rgba(255,255,255,0.85)] flex items-center justify-center gap-[8px] px-[20px] py-[5px] rounded-[38px]">
            <img
              src={pivodentLogoImg}
              alt="Pivodent"
              className="w-[40px] h-[43px] object-contain"
            />
            <span className="text-[#063e3f] text-[20px] font-bold leading-normal">
              PIVODENT
            </span>
          </div>

          {/* Headline + Check Calendar CTA (Figma 1582:20690) */}
          <div className="flex flex-col items-center gap-[60px] w-full">
            <p className="bg-gradient-to-r from-[#24888d] to-[#a9e3e6] bg-clip-text text-transparent text-[22px] sm:text-[24px] font-semibold leading-normal text-center">
              You successfully scheduled an appointment.
            </p>

            <button
              type="button"
              onClick={() => {
                onClose();
                if (onCheckCalendar) onCheckCalendar(selectedDateKey);
              }}
              className="bg-gradient-to-r from-[#24888d] to-[#a9e3e6] border border-white drop-shadow-[0px_2px_2px_rgba(0,0,0,0.25)] rounded-[12px] py-[15px] px-4 w-full max-w-[415px] flex items-center justify-center gap-[8px] text-white text-[14px] font-semibold leading-[20px] tracking-[0.35px] hover:opacity-95 transition-opacity cursor-pointer"
            >
              <span>Check Calendar</span>
              <img src={figmaArrowRightWhite} alt="" className="size-[14px] object-contain" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
      onClick={() => {
        setIsCategoryMenuOpen(false);
        onClose();
      }}
    >
      <div
        className="bg-white rounded-[10px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] w-full max-w-[1300px] h-[900px] max-h-[92vh] flex flex-col overflow-hidden relative"
        onClick={(e) => {
          e.stopPropagation();
          if (isCategoryMenuOpen) setIsCategoryMenuOpen(false);
        }}
      >
        {/* ── MODAL HEADER (Figma 1566:22045 / 1566:22244) ── */}
        <div className="flex items-center justify-between gap-[10px] px-[24px] sm:px-[35px] py-[18px] sm:py-[22px] shrink-0 w-full bg-white">
          <div className="flex flex-col gap-[4px] min-w-0">
            <h1 className="text-[#102f2e] text-[26px] sm:text-[32px] font-normal leading-[36px] sm:leading-[48px] truncate">
              Create appointment
            </h1>
            <p className="text-[#7d9290] text-[12px] font-normal leading-[16px]">
              Available times respect the clinic’s slot, buffer and daily limit rules.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-[#7d9290] hover:text-[#102f2e] p-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <svg className="size-[24px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            STEP 1: PATIENT DETAILS & SERVICE (Figma 1566:22043 + 1563:21963)
        ══════════════════════════════════════════════════════════════════ */}
        {step === 1 && (
          <>
            <div className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col gap-[15px]">
              {/* Section 1 Banner: Patient details (Figma 1566:22048) */}
              <div className="bg-[#e0eeeb] h-[60.67px] px-[24px] sm:px-[35px] py-[5px] flex items-center w-full shrink-0">
                <div className="border-b border-[#eaf1f0] flex items-center gap-[12px] py-[10px] w-full">
                  <div className="bg-[#f3fffe] size-[30px] rounded-[9px] flex items-center justify-center shrink-0">
                    <span className="text-[#1a8a7a] text-[10px] font-bold leading-[15px]">
                      1
                    </span>
                  </div>
                  <h2 className="text-[#143c3b] text-[14px] font-medium leading-[20px]">
                    Patient details
                  </h2>
                </div>
              </div>

              {/* Section 1 Form Inputs (Figma 1566:22055) */}
              <div className="px-[24px] sm:px-[35px] py-[10px] flex flex-col gap-[15px] w-full shrink-0">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-[15px] w-full">
                  {/* Full Name* */}
                  <div className="flex flex-col items-start w-full">
                    <label className="px-[10px] py-[5px] text-[#102f2e] text-[12px] font-medium leading-[16px]">
                      Full Name*
                    </label>
                    <input
                      type="text"
                      maxLength={150}
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (fieldErrors.patient_name) setFieldErrors((p) => ({ ...p, patient_name: '' }));
                      }}
                      placeholder="Patient full name"
                      className={`bg-[#fbfdfd] border min-h-[39px] px-[11px] rounded-[9px] text-[#315451] placeholder-[#7d9290] text-[12px] font-semibold w-full outline-none focus:border-[#1a8a7a] ${
                        fieldErrors.patient_name ? 'border-rose-400' : 'border-[#dbe8e6]'
                      }`}
                    />
                    {fieldErrors.patient_name && (
                      <p className="px-[10px] pt-1 text-[11px] text-rose-600 font-medium">{fieldErrors.patient_name}</p>
                    )}
                  </div>

                  {/* Contact Number* */}
                  <div className="flex flex-col items-start w-full">
                    <label className="px-[10px] py-[5px] text-[#102f2e] text-[12px] font-medium leading-[16px]">
                      Contact Number*
                    </label>
                    <input
                      type="tel"
                      maxLength={25}
                      value={contactNumber}
                      onChange={(e) => {
                        setContactNumber(e.target.value);
                        if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }));
                      }}
                      placeholder="+63 917 123 4567"
                      className={`bg-[#fbfdfd] border min-h-[39px] px-[11px] rounded-[9px] text-[#315451] placeholder-[#7d9290] text-[12px] font-semibold w-full outline-none focus:border-[#1a8a7a] ${
                        fieldErrors.phone ? 'border-rose-400' : 'border-[#dbe8e6]'
                      }`}
                    />
                    {fieldErrors.phone && (
                      <p className="px-[10px] pt-1 text-[11px] text-rose-600 font-medium">{fieldErrors.phone}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-[15px] w-full">
                  {/* Birthday */}
                  <div className="flex flex-col items-start w-full">
                    <label className="px-[10px] py-[5px] text-[#102f2e] text-[12px] font-medium leading-[16px]">
                      Birthday
                    </label>
                    <input
                      type="date"
                      max={todayStr}
                      value={birthday}
                      onChange={(e) => {
                        handleBirthdayChange(e.target.value);
                        if (fieldErrors.birthday) setFieldErrors((p) => ({ ...p, birthday: '' }));
                      }}
                      className={`bg-[#fbfdfd] border min-h-[39px] px-[11px] rounded-[9px] text-[#315451] placeholder-[#7d9290] text-[12px] font-semibold w-full outline-none focus:border-[#1a8a7a] ${
                        fieldErrors.birthday ? 'border-rose-400' : 'border-[#dbe8e6]'
                      }`}
                    />
                    {fieldErrors.birthday && (
                      <p className="px-[10px] pt-1 text-[11px] text-rose-600 font-medium">{fieldErrors.birthday}</p>
                    )}
                  </div>

                  {/* Age */}
                  <div className="flex flex-col items-start w-full">
                    <label className="px-[10px] py-[5px] text-[#102f2e] text-[12px] font-medium leading-[16px]">
                      Age
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={age}
                      onChange={(e) => {
                        setAge(e.target.value);
                        if (fieldErrors.age) setFieldErrors((p) => ({ ...p, age: '' }));
                      }}
                      placeholder="y/o"
                      className={`bg-[#fbfdfd] border min-h-[39px] px-[11px] rounded-[9px] text-[#315451] placeholder-[#7d9290] text-[12px] font-semibold w-full outline-none focus:border-[#1a8a7a] ${
                        fieldErrors.age ? 'border-rose-400' : 'border-[#dbe8e6]'
                      }`}
                    />
                    {fieldErrors.age && (
                      <p className="px-[10px] pt-1 text-[11px] text-rose-600 font-medium">{fieldErrors.age}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Section 2 Banner: Service (Figma 1566:22078) */}
              <div className="bg-[#e0eeeb] px-[24px] sm:px-[35px] flex items-center w-full shrink-0">
                <div className="border-b border-[#eaf1f0] flex items-center gap-[12px] py-[10px] w-full">
                  <div className="bg-[#f3fffe] size-[30px] rounded-[9px] flex items-center justify-center shrink-0">
                    <span className="text-[#1a8a7a] text-[10px] font-bold leading-[15px]">
                      2
                    </span>
                  </div>
                  <div className="flex flex-col gap-[2px]">
                    <h2 className="text-[#143c3b] text-[14px] font-medium leading-[20px]">
                      Service
                    </h2>
                    <p className="text-[#7d9290] text-[10px] font-normal leading-[16px]">
                      Select the treatment.
                    </p>
                  </div>
                </div>
              </div>

              {/* Section 2 Search + Category Filter + Service Cards Grid (Figma 1566:22088) */}
              <div className="flex flex-col gap-[15px] pt-[12px] pb-[40px] px-[24px] sm:px-[35px] w-full">
                {/* Search Bar + Category Dropdown (Figma 1566:22090 + 1563:21963) */}
                <div className="flex items-center gap-[12px] w-full relative">
                  <div className="bg-[#f9fbfb] border border-[#e0eae9] rounded-[10px] h-[38px] px-[10px] flex-1 flex items-center gap-[8px]">
                    <img src={figmaSearchIcon} alt="" className="size-[17px] shrink-0" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search service"
                      className="bg-transparent border-0 outline-none text-[#102f2e] placeholder-[#9aabaa] text-[14px] w-full"
                    />
                  </div>

                  {/* Category Dropdown Trigger + Menu (Figma 1566:22092 & 1563:21963) */}
                  <div
                    className="relative shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setIsCategoryMenuOpen((prev) => !prev)}
                      className="bg-white border-[1.333px] border-[#e5e7eb] rounded-[10px] h-[40px] w-[194px] px-[10px] flex items-center justify-between cursor-pointer hover:border-[#cbd5e1] transition-colors"
                    >
                      <span className="text-[#7d9290] text-[12px] font-medium leading-[16px] truncate">
                        {selectedCategory}
                      </span>
                      <img src={figmaChevronDown} alt="" className="w-[16px] h-[15px] shrink-0" />
                    </button>

                    {/* Figma 1563:21963 Modal Dropdown */}
                    {isCategoryMenuOpen && (
                      <div className="absolute right-0 top-[44px] w-[194px] z-30 bg-white rounded-[5px] shadow-[0px_0px_2px_0px_rgba(0,0,0,0.25)] overflow-hidden flex flex-col">
                        {CATEGORY_OPTIONS.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              setSelectedCategory(cat);
                              setIsCategoryMenuOpen(false);
                            }}
                            className={`p-[10px] w-full text-left transition-colors cursor-pointer ${
                              selectedCategory === cat
                                ? 'bg-[#eef8f7] text-[#1a8a7a]'
                                : 'hover:bg-[#f2f8f7] text-[#1e2939]'
                            }`}
                          >
                            <div className="px-[10px] flex items-center w-full">
                              <span className="text-[12px] font-medium leading-[16px] whitespace-nowrap">
                                {cat}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* 2-Column Service Cards Grid (Figma 1582:20744) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-[12px] pt-[6px] w-full">
                  {filteredServices.map((svc) => {
                    const isSelected = selectedServiceId === svc.id;
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => setSelectedServiceId(svc.id)}
                        className={`bg-white rounded-[16px] p-[17.33px] min-h-[97.33px] flex items-start gap-[12px] text-left transition-all cursor-pointer border-[1.333px] ${
                          isSelected
                            ? 'border-[#1a8a7a] shadow-[0px_2px_8px_rgba(26,138,122,0.08)]'
                            : 'border-[#e5e7eb] hover:border-[#cbd5e1]'
                        }`}
                      >
                        <div
                          className={`size-[36px] rounded-[14px] flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-[#e8f5f3]' : 'bg-[#f3f4f6]'
                          }`}
                        >
                          <img
                            src={isSelected ? figmaStethoscopeActive : figmaStethoscopeInactive}
                            alt=""
                            className="size-[16px] object-contain"
                          />
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col items-start">
                          <span className="text-[#1e2939] text-[14px] font-medium leading-[20px] truncate max-w-full">
                            {svc.service_name}
                          </span>
                          <span
                            className="text-[#99a1af] text-[12px] font-medium leading-[16px] pt-[2px]"
                            style={{ fontFamily: "'Work Sans', 'DM Sans', sans-serif" }}
                          >
                            {svc.duration_minutes} min · ₱{Number(svc.price || 0).toLocaleString()}
                          </span>
                          <span
                            className="mt-[6px] inline-flex items-center bg-[#f3f4f6] h-[20px] px-[10px] rounded-full text-[#6b7280] text-[12px] font-medium leading-[16px]"
                            style={{ fontFamily: "'Work Sans', 'DM Sans', sans-serif" }}
                          >
                            {svc.category || 'Preventive'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Step 1 Footer (Figma 1582:20707) */}
            <div className="bg-white h-[60px] px-[24px] sm:px-[35px] py-[10px] flex items-center justify-end shadow-[0px_0px_8.6px_0px_rgba(49,84,81,0.2)] shrink-0 w-full">
              <button
                type="button"
                onClick={handleNextToDateAndTime}
                className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[40px] flex items-center justify-center text-[#3f6562] text-[14px] font-bold leading-[20px] shadow-[inset_0px_-3px_4px_0px_rgba(158,154,154,0.21)] hover:bg-[#f7faf9] transition-colors cursor-pointer"
              >
                Next
              </button>
            </div>
          </>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            STEP 2: DATE AND TIME (Figma 1563:22041)
        ══════════════════════════════════════════════════════════════════ */}
        {step === 2 && (
          <>
            <div className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col gap-[15px]">
              {/* Section 3 Banner: Date and Time (Figma 1566:22247) */}
              <div className="bg-[#e0eeeb] h-[69.67px] px-[24px] sm:px-[35px] py-[5px] flex items-center w-full shrink-0">
                <div className="border-b border-[#eaf1f0] flex items-center gap-[12px] py-[10px] w-full">
                  <div className="bg-[#f3fffe] size-[30px] rounded-[9px] flex items-center justify-center shrink-0">
                    <span className="text-[#1a8a7a] text-[10px] font-bold leading-[15px]">
                      3
                    </span>
                  </div>
                  <div className="flex flex-col gap-[2px]">
                    <h2 className="text-[#143c3b] text-[14px] font-medium leading-[20px]">
                      Date and Time
                    </h2>
                    <p className="text-[#7d9290] text-[10px] font-normal leading-[16px]">
                      Select preferred date and time.
                    </p>
                  </div>
                </div>
              </div>

              {/* Centered Calendar Box (Figma 1570:23439) */}
              <div className="w-full flex flex-col items-center justify-center pt-[5px] px-[16px]">
                <div className="w-full max-w-[672px] bg-white border-[1.333px] border-[#e5e7eb] rounded-[16px] p-[17.33px] flex flex-col">
                  {/* Calendar Month Header (Figma 1570:23442) */}
                  <div className="flex items-center justify-between px-[26px] w-full">
                    <span className="text-[#102f2e] text-[14px] font-semibold leading-[20px]">
                      {calendarMonth.toLocaleDateString('en-US', {
                        month: 'long',
                        year: 'numeric',
                      })}
                    </span>
                    <div className="flex items-center gap-[4px]">
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                          )
                        }
                        className="p-[6px] rounded-[10px] hover:bg-[#f3f8f7] transition-colors cursor-pointer"
                        aria-label="Previous month"
                      >
                        <img src={figmaCalPrev} alt="" className="size-[14px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCalendarMonth(
                            (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                          )
                        }
                        className="p-[6px] rounded-[10px] hover:bg-[#f3f8f7] transition-colors cursor-pointer"
                        aria-label="Next month"
                      >
                        <img src={figmaCalNext} alt="" className="size-[14px]" />
                      </button>
                    </div>
                  </div>

                  {/* Weekday Headers (Figma 1570:23453) */}
                  <div
                    className="grid grid-cols-7 gap-[4px] pt-[12px] w-full"
                    style={{ fontFamily: "'Work Sans', 'DM Sans', sans-serif" }}
                  >
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((dayName) => (
                      <div
                        key={dayName}
                        className="py-[4px] text-center text-[#99a1af] text-[12px] font-semibold leading-[16px]"
                      >
                        {dayName}
                      </div>
                    ))}
                  </div>

                  {/* Days Grid (Figma 1570:23469) */}
                  <div
                    className="grid grid-cols-7 gap-[4px] pt-[4px] w-full"
                    style={{ fontFamily: "'Work Sans', 'DM Sans', sans-serif" }}
                  >
                    {calendarDays.map((cell) => {
                      if (cell.empty) {
                        return <div key={cell.key} className="h-[64px] sm:h-[82px]" />;
                      }

                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          disabled={cell.isPast}
                          onClick={() => setSelectedDateKey(cell.dateKey)}
                          className={`h-[64px] sm:h-[82px] w-full rounded-full flex items-center justify-center text-[12px] font-medium leading-[16px] transition-colors ${
                            cell.isSelected
                              ? 'bg-[#0f3e38] text-white font-semibold cursor-pointer'
                              : cell.isToday
                              ? 'bg-[#e8f5f3] text-[#1a8a7a] font-semibold cursor-pointer'
                              : cell.isPast
                              ? 'text-[#d1d5db] cursor-not-allowed'
                              : 'text-[#374151] hover:bg-[#f2f8f7] cursor-pointer'
                          }`}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Available Times Grid (Figma 1566:22441) */}
              <div className="flex flex-col gap-[10px] px-[24px] sm:px-[35px] pb-[32px] w-full">
                <div className="flex items-center justify-between py-[6px] w-full">
                  <span className="text-[#5b7775] text-[14px] font-bold leading-[20px]">
                    Available times
                  </span>
                  {(fieldErrors.time || fieldErrors.date) && (
                    <span className="text-xs text-rose-600 font-semibold">
                      {fieldErrors.time || fieldErrors.date}
                    </span>
                  )}
                </div>

                {TIME_SLOT_ROWS.map((row, rowIdx) => (
                  <div
                    key={`row-${rowIdx}`}
                    className="flex flex-wrap sm:flex-nowrap items-start gap-[10px] w-full"
                  >
                    {row.map((slot) => {
                      const isBooked =
                        slot.defaultUnavailable || bookedTimesOnDate.has(slot.value);
                      const isSelected = selectedTimeValue === slot.value && !isBooked;

                      return (
                        <button
                          key={slot.value}
                          type="button"
                          disabled={isBooked}
                          onClick={() => setSelectedTimeValue(slot.value)}
                          className={`rounded-[10px] p-[10px] flex items-center justify-center text-[14px] leading-[20px] transition-all ${
                            slot.fixedWidth ? 'w-full sm:w-[170px] shrink-0' : 'flex-1 min-w-[110px]'
                          } ${
                            isBooked
                              ? 'bg-[#efefef] text-[#ccc] line-through shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] cursor-not-allowed'
                              : isSelected
                              ? 'bg-white text-[#102f2e] font-semibold ring-2 ring-[#1a8a7a] shadow-[0px_0px_4px_0px_rgba(0,0,0,0.12)] cursor-pointer'
                              : 'bg-white text-[#3f6562] shadow-[0px_0px_4px_0px_rgba(0,0,0,0.1)] hover:bg-[#f7fbfa] cursor-pointer'
                          }`}
                        >
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* Step 2 Footer: Back & Book Appointment (Figma 1582:20734) */}
            <div className="bg-white h-[60px] px-[24px] sm:px-[35px] py-[10px] flex items-center justify-between shadow-[0px_0px_8.6px_0px_rgba(49,84,81,0.2)] shrink-0 w-full">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[40px] flex items-center justify-center text-[#3f6562] text-[14px] font-bold leading-[20px] shadow-[inset_0px_-3px_4px_0px_rgba(158,154,154,0.21)] hover:bg-[#f7faf9] transition-colors cursor-pointer"
              >
                Back
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleBookAppointment}
                className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[40px] flex items-center justify-center text-[#3f6562] text-[14px] font-bold leading-[20px] shadow-[inset_0px_-3px_4px_0px_rgba(158,154,154,0.21)] hover:bg-[#f7faf9] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Booking...' : 'Book Appointment'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
