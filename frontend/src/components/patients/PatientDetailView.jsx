import { useState, useMemo, useEffect } from 'react';
import { useNotifications } from '../../context/NotificationContext';
import { getPatientEhr, createSoapNote, updatePatient } from '../../api';
import { patientSchema, validateWithSchema } from '../../validation/schemas';
import { getRoleConfig } from '../../utils/permissions';

// Figma Icons
import figmaPrintIcon from '../../assets/dashboard/clinic-owner/figma-print.svg';
import figmaNoteIcon from '../../assets/dashboard/clinic-owner/figma-note-icon.svg';
import figmaCheckProcedure from '../../assets/dashboard/clinic-owner/figma-check-procedure.svg';

const MEDICAL_QUESTIONS = [
  { id: 'goodHealth', label: '1. Are you in good health?' },
  { id: 'underTreatment', label: '2. Are you under medical treatment now?' },
  { id: 'seriousIllness', label: '3. Have you ever had any serious illness or surgical operation?' },
  { id: 'hospitalized', label: '4. Have you ever been hospitalized?' },
  { id: 'medication', label: '5. Are you taking any prescription/non-prescription medication?' },
  { id: 'tobacco', label: '6. Do you use tobacco products?' },
  { id: 'drugs', label: '7. Do you use alcohol, cocaine, or other dangerous drugs?' },
];

const ALLERGY_OPTIONS = [
  'Local Anesthetic (ex. Lidocaine)',
  'Penicillin/Antibiotics',
  'Sulfa Drugs',
  'Aspirin',
  'Latex',
  'Others',
];

const WOMEN_QUESTIONS = [
  { id: 'pregnant', label: 'Are you pregnant?' },
  { id: 'nursing', label: 'Are you nursing?' },
  { id: 'birthControl', label: 'Are you taking birth control pills?' },
];

const MEDICAL_CONDITIONS = [
  'Heart Disease',
  'Heart Murmur',
  'High Blood Pressure',
  'Low Blood Pressure',
  'Epilepsy/Convulsions',
  'AIDS or HIV Infection',
  'Rheumatic Fever',
  'Sexually Transmitted Disease',
  'Stomach Troubles/Ulcers',
  'Hay Fever/Allergies',
  'Respiratory Problems',
  'Hepatitis/Jaundice',
  'Fainting Seizure',
  'Tuberculosis',
  'Rapid Weight Loss',
  'Swollen Ankles',
  'Radiation Therapy',
  'Kidney Disease',
  'Joint Replacement/Implant',
  'Diabetes',
  'Heart Surgery',
  'Chest Pain',
  'Heart Attack',
  'Stroke',
  'Thyroid Problem',
  'Cancer/Tumors',
  'Anemia',
  'Angina',
  'Asthma',
  'Emphysema',
  'Bleeding Problems',
  'Blood Diseases',
  'Head Injuries',
  'Arthritis/Rheumatism',
  'Other',
];

function DashedField({ label, value, isEditing, onChange, placeholder = '—', className = '', type = 'text' }) {
  return (
    <div className={`flex flex-col items-start ${className}`}>
      {label && (
        <span className="text-[#7d9290] text-[10px] font-bold tracking-[0.5px] uppercase leading-[15px] whitespace-nowrap">
          {label}
        </span>
      )}
      <div className="w-full pt-[3.75px]">
        {isEditing ? (
          <input
            type={type}
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder === '—' ? '' : placeholder}
            className="w-full min-h-[32px] pb-[5px] pt-[4px] border-b-[1.333px] border-dashed border-[#1a8a7a] bg-[#f8fbfa] px-1.5 text-[14px] leading-[20px] text-[#1e2939] focus:outline-none rounded-t-[4px]"
          />
        ) : (
          <div className="w-full min-h-[32px] pb-[6.958px] pt-[5.625px] border-b-[1.333px] border-dashed border-[rgba(0,0,0,0.1)] flex items-center">
            {value ? (
              <span className="text-[#1e2939] text-[14px] font-normal leading-[20px]">
                {value}
              </span>
            ) : (
              <span className="text-[#c0cccc] text-[13.125px] font-normal leading-[18.75px]">
                —
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function YesNoRadio({ value, onChange, isEditing, textMuted = true }) {
  const inactiveText = textMuted ? 'text-[#c0cccc]' : 'text-[#7d9290]';
  return (
    <div className="flex items-center gap-[11.25px] shrink-0">
      {['Yes', 'No'].map((option) => {
        const selected = value === option;
        return (
          <button
            key={option}
            type="button"
            disabled={!isEditing}
            onClick={() => isEditing && onChange(selected ? null : option)}
            className={`flex items-center gap-[3.75px] ${isEditing ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <div
              className={`size-[13.125px] rounded-full border-[1.333px] flex items-center justify-center shrink-0 ${
                selected ? 'border-[#021916]' : 'border-[#ddd]'
              }`}
            >
              {selected && (
                <div className="size-[5.625px] rounded-full bg-[#064b42]" />
              )}
            </div>
            <span
              className={`text-[11.25px] font-semibold leading-[15px] ${
                selected ? 'text-[#021916]' : inactiveText
              }`}
            >
              {option}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default function PatientDetailView({ patient, user: propUser, onBack }) {
  const { showToast } = useNotifications();

  // Current logged in user / clinician resolver
  const currentUser = useMemo(() => {
    if (propUser && (propUser.name || propUser.full_name)) return propUser;
    try {
      const saved = localStorage.getItem('user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }, [propUser]);

  const canWriteClinicalNotes = useMemo(
    () => getRoleConfig(currentUser).canWriteClinicalNotes,
    [currentUser]
  );

  const currentClinic = useMemo(() => {
    try {
      const saved = localStorage.getItem('clinic');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }, []);

  const currentDoctorName = useMemo(() => {
    const rawName = currentUser?.name || currentUser?.full_name || currentClinic?.owner_name || '';
    if (!rawName) return 'Attending Clinician';
    const trimmed = rawName.trim();
    if (/^dr\.?\s+/i.test(trimmed)) {
      return trimmed;
    }
    const role = (currentUser?.role || '').toLowerCase();
    if (role === 'staff' || role === 'receptionist') {
      return trimmed;
    }
    return `Dr. ${trimmed}`;
  }, [currentUser, currentClinic]);

  // Editable clinician attribution for documenting notes
  const [clinicianName, setClinicianName] = useState(() => currentDoctorName || '');

  // Active Tab: 'personal' | 'visits' | 'treatment'
  const [activeTab, setActiveTab] = useState('personal');

  // Selected visit for detailed drill-down (Figma 1490:22529)
  const [selectedVisit, setSelectedVisit] = useState(null);

  // New Note state in Visit Record
  const [visitNoteInput, setVisitNoteInput] = useState('');

  // Treatment Notes timeline list (kept in state, synced with authenticated EHR API — never persisted to localStorage)
  const [treatmentNotes, setTreatmentNotes] = useState([]);
  const [newTimelineNote, setNewTimelineNote] = useState('');

  // Fetch real electronic health records (SOAP notes) from the backend
  useEffect(() => {
    if (!patient?.id) return undefined;
    const controller = new AbortController();
    getPatientEhr(patient.id, { signal: controller.signal })
      .then((ehr) => {
        if (controller.signal.aborted || !ehr) return;
        if (Array.isArray(ehr.soap_notes) && ehr.soap_notes.length > 0) {
          const ehrTimeline = ehr.soap_notes.map((sn) => {
            const rawDoc = sn.performed_by?.name || sn.doctor || currentDoctorName;
            const docName = /^dr\.?\s+/i.test(rawDoc) ? rawDoc : `Dr. ${rawDoc}`;
            const dateStr = sn.service_date
              ? new Date(sn.service_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
              : 'Recent';
            const noteText = sn.doctor_notes || sn.soap_assessment || sn.service_provided || sn.soap_subjective || '';
            return {
              id: sn.id,
              doctor: docName,
              date: dateStr,
              note: noteText,
            };
          });
          setTreatmentNotes((prev) => {
            const existingIds = new Set(ehrTimeline.map((n) => n.id));
            const localOnly = prev.filter((n) => !existingIds.has(n.id) && n.doctor !== 'Dr. Maria Santos');
            return [...localOnly, ...ehrTimeline];
          });
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        console.warn('Could not load patient EHR notes:', err);
      });
    return () => {
      controller.abort();
    };
  }, [patient?.id, currentDoctorName]);

  // Parse patient full name
  const rawName = patient?.full_name || 'Maria Lopez';
  const nameParts = rawName.trim().split(' ').filter(Boolean);
  const initialLastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : nameParts[0] || 'Lopez';
  const initialFirstName = nameParts.length > 1 ? nameParts.slice(0, nameParts.length - 1).join(' ') : nameParts[0] || 'Maria';

  // PDA Form State (Figma 1476:22206)
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingPersonal, setIsSavingPersonal] = useState(false);
  const [personalErrors, setPersonalErrors] = useState({});
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [formData, setFormData] = useState({
    lastName: initialLastName,
    firstName: initialFirstName,
    middleName: '',
    nickname: '',
    sex: patient?.gender || patient?.sex || 'Female',
    birthdate: patient?.birth_date || '1990-03-14',
    age: patient?.age ? String(patient.age) : '',
    religion: '',
    nationality: patient?.nationality || '',
    homeAddress: patient?.address || '123 Rizal St, Makati City',
    homeNo: '',
    officeNo: '',
    faxNo: '',
    mobileNo: patient?.contact_number || '+63 902 432 3987',
    email: patient?.email || 'marialopez@email.com',
    occupation: patient?.occupation || 'Accountant',
    dentalInsurance: patient?.insurance || '',
    effectiveDate: '',
    guardianName: '',
    referredBy: '',
    // Dental History
    previousDentist: '',
    lastDentalVisit: patient?.lastVisitDate && patient.lastVisitDate !== 'No previous visit' ? patient.lastVisitDate : '2026-06-12',
    // Medical History
    physicianName: '',
    physicianSpecialty: '',
    physicianAddress: '',
    medicalAnswers: {},
    allergies: [],
    bleedingTime: '',
    bloodType: '',
    bloodPressure: '',
    womenAnswers: {},
    conditions: [],
  });

  const handleChange = (field, val) => {
    setFormData((prev) => ({ ...prev, [field]: val }));
  };

  const toggleArrayItem = (field, item) => {
    setFormData((prev) => {
      const current = prev[field] || [];
      const exists = current.includes(item);
      return {
        ...prev,
        [field]: exists ? current.filter((v) => v !== item) : [...current, item],
      };
    });
  };

  const handleSavePersonalInfo = async () => {
    if (isSavingPersonal) return;
    setPersonalErrors({});

    const combinedName = [formData.firstName, formData.middleName, formData.lastName]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(' ');

    const medicalSummaryParts = [];
    if (formData.allergies?.length) medicalSummaryParts.push(`Allergies: ${formData.allergies.join(', ')}`);
    if (formData.conditions?.length) medicalSummaryParts.push(`Conditions: ${formData.conditions.join(', ')}`);
    if (formData.bloodPressure?.trim()) medicalSummaryParts.push(`BP: ${formData.bloodPressure.trim()}`);
    if (formData.bloodType?.trim()) medicalSummaryParts.push(`Blood Type: ${formData.bloodType.trim()}`);

    const check = validateWithSchema(patientSchema, {
      full_name: combinedName,
      contact_number: formData.mobileNo,
      email: formData.email,
      birth_date: formData.birthdate,
      age: formData.age,
      gender: formData.sex,
      address: formData.homeAddress,
      medical_history: medicalSummaryParts.join('; '),
      notes: formData.referredBy ? `Referred by: ${formData.referredBy}` : '',
    });

    if (!check.success) {
      setPersonalErrors(check.errors);
      showToast(Object.values(check.errors)[0] || 'Please check the patient information fields.', 'warning');
      return;
    }

    if (!patient?.id) {
      setIsEditing(false);
      showToast('Patient record updated locally.', 'info');
      return;
    }

    setIsSavingPersonal(true);
    try {
      await updatePatient(patient.id, {
        full_name: check.data.full_name,
        contact_number: check.data.contact_number,
        email: check.data.email || null,
        birth_date: check.data.birth_date || null,
        age: check.data.age !== '' ? Number(check.data.age) : null,
        gender: check.data.gender || null,
        address: check.data.address || null,
        medical_history: check.data.medical_history || null,
        notes: check.data.notes || null,
      });
      setIsEditing(false);
      showToast('Patient PDA record updated successfully!', 'success');
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setPersonalErrors(err.fieldErrors);
      }
      showToast(err.message || 'Failed to update patient record.', 'error');
    } finally {
      setIsSavingPersonal(false);
    }
  };

  const handleCancelPersonalInfo = () => {
    setPersonalErrors({});
    setIsEditing(false);
  };

  // Avatar initials
  const initials = useMemo(() => {
    if (!rawName) return 'PT';
    const parts = rawName.trim().split(' ').filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }, [rawName]);

  const patientPhone = patient?.contact_number || formData.mobileNo;
  const patientEmail = patient?.email || formData.email;
  const patientLastVisit = patient?.lastVisitDate || 'No previous visit';

  // Visit history list
  const [visitList, setVisitList] = useState(() => [
    {
      id: 1,
      date: '12 Jun 2025',
      service: 'Oral Prophylaxis',
      dentist: currentDoctorName,
      status: 'Completed',
      price: '₱400',
      duration: '45 minutes',
      source: 'Email',
      area: 'Full mouth',
      notes: 'Routine cleaning completed. Light calculus was removed and gum health has improved since the previous visit.',
      followUp: 'Routine checkup recommended in six months.',
      procedures: [
        'Oral examination',
        'Scaling and polishing',
        'Fluoride application',
      ],
    },
    {
      id: 2,
      date: '18 Jan 2025',
      service: 'Dental Filling',
      dentist: 'Dr. Carlos Reyes',
      status: 'Completed',
      price: '₱600',
      duration: '30 minutes',
      source: 'Email',
      area: 'Upper Right Molar #16',
      notes: 'Composite resin filling placed on tooth #16 occlusal surface.',
      followUp: 'Observe for hot/cold sensitivity over next 2 weeks.',
      procedures: [
        'Local anesthesia administration',
        'Caries removal and cavity preparation',
        'Light-cured composite placement',
      ],
    },
  ]);

  const handleSaveVisitNote = () => {
    if (!canWriteClinicalNotes) {
      showToast('Only dentists can write treatment notes for patients.', 'warning');
      return;
    }
    if (!visitNoteInput.trim()) {
      showToast('Please type a treatment note before saving.', 'warning');
      return;
    }
    const updatedNote = visitNoteInput.trim();
    const docName = selectedVisit?.dentist || clinicianName.trim() || currentDoctorName;
    if (selectedVisit) {
      setSelectedVisit((prev) => ({ ...prev, notes: updatedNote }));
      setVisitList((prev) =>
        prev.map((v) => (v.id === selectedVisit.id ? { ...v, notes: updatedNote } : v))
      );
    }
    setTreatmentNotes((prev) => [
      {
        id: Date.now(),
        doctor: docName,
        date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        note: updatedNote,
      },
      ...prev.filter((n) => n.doctor !== 'Dr. Maria Santos'),
    ]);
    setVisitNoteInput('');
    showToast('Treatment note saved successfully!', 'success');
  };

  const handleAddTimelineNote = async () => {
    if (!canWriteClinicalNotes) {
      showToast('Only dentists can write clinical notes for patients.', 'warning');
      return;
    }
    if (isSavingNote) return;
    setNoteError('');
    if (!newTimelineNote.trim()) {
      const msg = 'Please enter clinical observations before saving.';
      setNoteError(msg);
      showToast(msg, 'warning');
      return;
    }
    const noteText = newTimelineNote.trim();
    const docName = clinicianName.trim() || currentDoctorName;
    const dateFormatted = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

    setIsSavingNote(true);
    try {
      let createdId = Date.now();
      if (patient?.id) {
        const saved = await createSoapNote(patient.id, {
          subjective: noteText,
          assessment: 'Clinical observation',
          plan: 'Follow-up as advised',
          doctor_notes: noteText,
          treatment: 'Clinical Observation',
          service_date: new Date().toISOString().slice(0, 10),
        });
        if (saved?.id || saved?.soap_note?.id) {
          createdId = saved.id || saved.soap_note.id;
        }
      }

      const newNoteObj = {
        id: createdId,
        doctor: docName,
        date: dateFormatted,
        note: noteText,
      };

      setTreatmentNotes((prev) => {
        const filtered = prev.filter((n) => n.doctor !== 'Dr. Maria Santos');
        return [newNoteObj, ...filtered];
      });

      setNewTimelineNote('');
      showToast('Treatment note added to timeline!', 'success');
    } catch (err) {
      const msg = err?.message || 'Failed to save treatment note.';
      setNoteError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleDeleteTimelineNote = (noteId) => {
    if (!canWriteClinicalNotes) return;
    setTreatmentNotes((prev) => prev.filter((n) => n.id !== noteId));
    showToast('Treatment note removed.', 'info');
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[#f3f8f7] overflow-x-hidden"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* ── Sub-header Banner (Figma 1476:22223 / 1490:22546 / 1507:20121) ── */}
      <div className="w-full px-4 sm:px-[20px] pt-[15px] pb-[10px]">
        <div className="bg-white rounded-[10px] px-[15px] py-[16px] shadow-[0px_3px_5px_0px_rgba(36,95,89,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-[10px] min-w-0">
            {/* Avatar Badge */}
            <div className="bg-[#f2fffb] border border-[#c8e5d2] rounded-[9px] size-[42px] flex items-center justify-center shrink-0">
              <span className="text-[#3f6562] text-[10px] font-bold leading-[16px]">
                {initials}
              </span>
            </div>

            {/* Patient Name & Contact Details */}
            <div className="flex flex-col gap-[2px] min-w-0">
              <div className="px-[4px] sm:px-[10px]">
                <h2 className="text-[#102f2e] text-[18px] font-normal leading-[28px] truncate">
                  {formData.firstName} {formData.lastName}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-[10px] px-[4px] sm:px-[10px] text-[#3f6562] text-[12px] font-medium leading-[16px]">
                <span className="min-w-[103px]">{patientPhone}</span>
                <span className="truncate">{patientEmail}</span>
                <span>{patientLastVisit}</span>
              </div>
            </div>
          </div>

          {/* Back to Patient Records Button */}
          <button
            type="button"
            onClick={onBack}
            className="flex items-center justify-center px-[10px] py-[5px] text-[#197c78] hover:text-[#125855] text-[12px] font-normal leading-[16px] transition-colors cursor-pointer self-start sm:self-center shrink-0 select-none"
          >
            ← Back to patient records
          </button>
        </div>
      </div>

      {/* ── Segmented Navigation Tabs (Figma 1480:20469 / 1490:22565 / 1507:20140) ── */}
      <div className="w-full px-4 sm:px-[20px] pb-[12px]">
        <div className="bg-[#e0eeeb] flex items-center p-[5px] rounded-[8px] w-full gap-[4px]">
          {[
            { id: 'personal', label: 'Personal Information' },
            { id: 'visits', label: 'Visit History' },
            { id: 'treatment', label: 'Treatment Notes' },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id !== 'visits') setSelectedVisit(null);
                  if (tab.id !== 'personal') setIsEditing(false);
                }}
                className={`flex-1 h-[40px] flex items-center justify-center rounded-[6px] text-[12px] font-medium leading-[16px] transition-all cursor-pointer select-none ${
                  isActive
                    ? 'bg-white text-[#1a8a7a] shadow-[0px_1px_2.5px_rgba(36,75,71,0.13)]'
                    : 'text-[#7d9290] hover:text-[#102f2e]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Tab Content Area ── */}
      <div className="w-full px-4 sm:px-[20px] pb-[25px] flex-1 flex flex-col">
        {/* ══════════════════════════════════════════════════════════════
            TAB 1: PERSONAL INFORMATION (Figma 1476:22206 - PDAFormView)
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'personal' && (
          <div className="max-w-[720px] w-full mx-auto flex flex-col gap-[22.5px] py-[5px] drop-shadow-[0px_3px_5px_rgba(36,95,89,0.03)]">
            {/* ── Card 1: PERSONAL INFORMATION ── */}
            <div className="bg-white border-[1.333px] border-[rgba(14,63,57,0.1)] rounded-[10px] p-[23.833px] w-full">
              {/* Section Title with Edit / Save controls */}
              <div className="border-b-[1.333px] border-[#021916] pb-[8.833px] flex items-center justify-between gap-4">
                <h3 className="text-[#021916] text-[18px] font-bold leading-[28px] uppercase">
                  PERSONAL INFORMATION
                </h3>
                <div className="flex items-center gap-2 shrink-0">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        disabled={isSavingPersonal}
                        onClick={handleSavePersonalInfo}
                        className="px-3 py-1 bg-[#1a8a7a] hover:bg-[#146e61] text-white text-[11px] font-semibold rounded-[6px] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isSavingPersonal ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelPersonalInfo}
                        className="px-3 py-1 bg-white border border-[#d6e6e4] text-[#416563] text-[11px] font-semibold rounded-[6px] hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsEditing(true)}
                      className="px-3 py-1 bg-white border border-[#d6e6e4] text-[#1a8a7a] hover:bg-[#f2fffb] text-[11px] font-semibold rounded-[6px] transition-colors cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                </div>
              </div>

              {/* Name Row (Last Name, First Name, Middle Name) */}
              {Object.keys(personalErrors).length > 0 && (
                <div className="mt-3 p-2.5 rounded-[8px] bg-rose-50 border border-rose-200 text-rose-700 text-[12px] font-medium">
                  {Object.values(personalErrors)[0]}
                </div>
              )}
              <div className="pt-[15px] w-full">
                <p className="text-[#7d9290] uppercase tracking-[0.5px]">
                  <span className="text-[10px] font-bold leading-[15px]">Name </span>
                  <span className="text-[9px] font-normal leading-[13.5px]">(Last Name, First Name, Middle Name)</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-[11.25px] pt-[7.5px]">
                  <DashedField
                    value={formData.lastName}
                    isEditing={isEditing}
                    placeholder="Last Name"
                    onChange={(val) => handleChange('lastName', val)}
                  />
                  <DashedField
                    value={formData.firstName}
                    isEditing={isEditing}
                    placeholder="First Name"
                    onChange={(val) => handleChange('firstName', val)}
                  />
                  <DashedField
                    value={formData.middleName}
                    isEditing={isEditing}
                    placeholder="Middle Name"
                    onChange={(val) => handleChange('middleName', val)}
                  />
                </div>
              </div>

              {/* Remaining Personal Info Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[22.5px] gap-y-[15px] pt-[18.75px]">
                {/* Row 1: Nickname & Sex */}
                <DashedField
                  label="Nickname"
                  value={formData.nickname}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('nickname', val)}
                />
                <div className="flex flex-col items-start">
                  <span className="text-[#7d9290] text-[10px] font-bold tracking-[0.5px] uppercase leading-[15px]">
                    Sex
                  </span>
                  <div className="flex items-center gap-[15px] pt-[10px]">
                    {['Male', 'Female'].map((option) => {
                      const selected = formData.sex?.toLowerCase() === option.toLowerCase();
                      return (
                        <button
                          key={option}
                          type="button"
                          disabled={!isEditing}
                          onClick={() => isEditing && handleChange('sex', option)}
                          className={`flex items-center gap-[5.625px] ${isEditing ? 'cursor-pointer' : 'cursor-default'}`}
                        >
                          <div
                            className={`size-[15px] rounded-full border-[1.333px] flex items-center justify-center shrink-0 ${
                              selected ? 'border-[#021916]' : 'border-[#ddd]'
                            }`}
                          >
                            {selected && (
                              <div className="size-[5.625px] rounded-full bg-[#064b42]" />
                            )}
                          </div>
                          <span
                            className={`text-[13.125px] font-normal leading-[18.75px] ${
                              selected ? 'text-[#021916]' : 'text-[#c0cccc]'
                            }`}
                          >
                            {option}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Row 2: Birthdate & Age */}
                <DashedField
                  label="Birthdate (mm/dd/yyyy)"
                  value={formData.birthdate}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('birthdate', val)}
                />
                <DashedField
                  label="Age"
                  value={formData.age}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('age', val)}
                />

                {/* Row 3: Religion & Nationality */}
                <DashedField
                  label="Religion"
                  value={formData.religion}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('religion', val)}
                />
                <DashedField
                  label="Nationality"
                  value={formData.nationality}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('nationality', val)}
                />

                {/* Row 4: Home Address (Full width) */}
                <DashedField
                  label="Home Address"
                  value={formData.homeAddress}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('homeAddress', val)}
                  className="sm:col-span-2"
                />

                {/* Row 5: Home No. & Office No. */}
                <DashedField
                  label="Home No."
                  value={formData.homeNo}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('homeNo', val)}
                />
                <DashedField
                  label="Office No."
                  value={formData.officeNo}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('officeNo', val)}
                />

                {/* Row 6: Fax No. & Cell / Mobile No. */}
                <DashedField
                  label="Fax No."
                  value={formData.faxNo}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('faxNo', val)}
                />
                <DashedField
                  label="Cell / Mobile No."
                  value={formData.mobileNo}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('mobileNo', val)}
                />

                {/* Row 7: Email Address (Full width) */}
                <DashedField
                  label="Email Address"
                  value={formData.email}
                  type="email"
                  isEditing={isEditing}
                  onChange={(val) => handleChange('email', val)}
                  className="sm:col-span-2"
                />

                {/* Row 8: Occupation & Dental Insurance */}
                <DashedField
                  label="Occupation"
                  value={formData.occupation}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('occupation', val)}
                />
                <DashedField
                  label="Dental Insurance"
                  value={formData.dentalInsurance}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('dentalInsurance', val)}
                />

                {/* Row 9: Effective Date */}
                <DashedField
                  label="Effective Date"
                  value={formData.effectiveDate}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('effectiveDate', val)}
                />

                {/* Row 10: Parent / Guardian's Name (Full width) */}
                <DashedField
                  label="Parent / Guardian's Name (for minors)"
                  value={formData.guardianName}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('guardianName', val)}
                  className="sm:col-span-2"
                />

                {/* Row 11: Referred By (Full width) */}
                <DashedField
                  label="Whom may we thank for referring you?"
                  value={formData.referredBy}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('referredBy', val)}
                  className="sm:col-span-2"
                />
              </div>
            </div>

            {/* ── Card 2: DENTAL HISTORY ── */}
            <div className="bg-white border-[1.333px] border-[rgba(14,63,57,0.1)] rounded-[10px] p-[23.833px] w-full">
              <div className="border-b-[1.333px] border-[#021916] pb-[8.833px]">
                <h3 className="text-[#021916] text-[18px] font-bold leading-[28px] uppercase">
                  DENTAL HISTORY
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[22.5px] pt-[15px]">
                <DashedField
                  label="Previous Dentist: Dr."
                  value={formData.previousDentist}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('previousDentist', val)}
                />
                <DashedField
                  label="Last Dental Visit"
                  value={formData.lastDentalVisit}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('lastDentalVisit', val)}
                />
              </div>
            </div>

            {/* ── Card 3: MEDICAL HISTORY ── */}
            <div className="bg-white border-[1.333px] border-[rgba(14,63,57,0.1)] rounded-[10px] p-[23.833px] w-full">
              <div className="border-b-[1.333px] border-[#021916] pb-[8.833px]">
                <h3 className="text-[#021916] text-[18px] font-bold leading-[28px] uppercase">
                  MEDICAL HISTORY
                </h3>
              </div>

              {/* Physician Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[22.5px] pt-[15px]">
                <DashedField
                  label="Name of Physician: Dr."
                  value={formData.physicianName}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('physicianName', val)}
                />
                <DashedField
                  label="Specialty (if applicable)"
                  value={formData.physicianSpecialty}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('physicianSpecialty', val)}
                />
                <DashedField
                  label="Office Address"
                  value={formData.physicianAddress}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('physicianAddress', val)}
                  className="sm:col-span-2"
                />
              </div>

              {/* Questions 1 - 7 */}
              <div className="pt-[22.5px] flex flex-col">
                {MEDICAL_QUESTIONS.map((q) => (
                  <div
                    key={q.id}
                    className="border-b-[1.333px] border-[rgba(0,0,0,0.06)] pt-[11.25px] pb-[12.583px] flex items-start justify-between gap-[11.25px]"
                  >
                    <p className="text-[#1e2939] text-[14px] font-normal leading-[20px]">
                      {q.label}
                    </p>
                    <YesNoRadio
                      value={formData.medicalAnswers[q.id]}
                      isEditing={isEditing}
                      onChange={(val) =>
                        handleChange('medicalAnswers', {
                          ...formData.medicalAnswers,
                          [q.id]: val,
                        })
                      }
                    />
                  </div>
                ))}

                {/* Question 8: Allergies */}
                <div className="border-b-[1.333px] border-[rgba(0,0,0,0.06)] pt-[11.25px] pb-[12.583px]">
                  <p className="text-[#1e2939] text-[14px] font-normal leading-[20px]">
                    8. Are you allergic to any of the following?
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[15px] gap-y-[7.5px] pt-[11.25px]">
                    {ALLERGY_OPTIONS.map((allergy) => {
                      const checked = formData.allergies.includes(allergy);
                      return (
                        <button
                          key={allergy}
                          type="button"
                          disabled={!isEditing}
                          onClick={() => isEditing && toggleArrayItem('allergies', allergy)}
                          className={`flex items-center gap-[7.5px] text-left ${
                            isEditing ? 'cursor-pointer' : 'cursor-default'
                          }`}
                        >
                          <div
                            className={`size-[13.125px] rounded-[3.75px] border-[1.333px] flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-[#1a8a7a] border-[#1a8a7a]'
                                : 'bg-white border-[rgba(0,0,0,0.2)]'
                            }`}
                          >
                            {checked && (
                              <span className="text-white text-[9px] font-bold leading-none">✓</span>
                            )}
                          </div>
                          <span className="text-[#315451] text-[11.25px] font-normal leading-[15px]">
                            {allergy}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Bleeding Time / Blood Type / Blood Pressure */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-[15px] pt-[22.5px]">
                <DashedField
                  label="Bleeding Time"
                  value={formData.bleedingTime}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('bleedingTime', val)}
                />
                <DashedField
                  label="Blood Type"
                  value={formData.bloodType}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('bloodType', val)}
                />
                <DashedField
                  label="Blood Pressure"
                  value={formData.bloodPressure}
                  isEditing={isEditing}
                  onChange={(val) => handleChange('bloodPressure', val)}
                />
              </div>

              {/* FOR WOMEN ONLY Callout Box */}
              <div className="pt-[22.5px]">
                <div className="bg-[#fafcfc] border-[1.333px] border-[rgba(14,63,57,0.1)] rounded-[8px] p-[16.333px] flex flex-col">
                  <span className="text-[#7d9290] text-[10px] font-bold tracking-[0.5px] uppercase leading-[15px]">
                    For Women Only
                  </span>
                  <div className="pt-[11.25px] flex flex-col">
                    {WOMEN_QUESTIONS.map((q, idx) => (
                      <div
                        key={q.id}
                        className={`pt-[11.25px] pb-[12.583px] flex items-start justify-between gap-[11.25px] ${
                          idx < WOMEN_QUESTIONS.length - 1
                            ? 'border-b-[1.333px] border-[rgba(0,0,0,0.06)]'
                            : 'pb-0'
                        }`}
                      >
                        <p className="text-[#102f2e] text-[14px] font-normal leading-[20px]">
                          {q.label}
                        </p>
                        <YesNoRadio
                          value={formData.womenAnswers[q.id]}
                          isEditing={isEditing}
                          textMuted={false}
                          onChange={(val) =>
                            handleChange('womenAnswers', {
                              ...formData.womenAnswers,
                              [q.id]: val,
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Do you have or have you had any of the following? */}
              <div className="pt-[22.5px]">
                <p className="text-[12px] font-medium leading-[16px]">
                  <span className="text-[#1e2939]">Do you have or have you had any of the following? </span>
                  <span className="text-[#7d9290]">Check all that apply</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-[15px] gap-y-[7.5px] pt-[11.25px]">
                  {MEDICAL_CONDITIONS.map((condition) => {
                    const checked = formData.conditions.includes(condition);
                    return (
                      <button
                        key={condition}
                        type="button"
                        disabled={!isEditing}
                        onClick={() => isEditing && toggleArrayItem('conditions', condition)}
                        className={`flex items-center gap-[7.5px] text-left ${
                          isEditing ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        <div
                          className={`size-[13.125px] rounded-[3.75px] border-[1.333px] flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#1a8a7a] border-[#1a8a7a]'
                              : 'bg-white border-[rgba(0,0,0,0.2)]'
                          }`}
                        >
                          {checked && (
                            <span className="text-white text-[9px] font-bold leading-none">✓</span>
                          )}
                        </div>
                        <span className="text-[#315451] text-[11.25px] font-normal leading-[15px]">
                          {condition}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 2: VISIT HISTORY (Figma 1490:22529)
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'visits' && (
          <div className="w-full flex flex-col gap-4">
            {!selectedVisit ? (
              /* ── Visit History Table ── */
              <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#edf3f2] flex items-center justify-between">
                  <div>
                    <h3 className="text-[#102f2e] text-[16px] font-semibold">Visit History</h3>
                    <p className="text-[#7d9290] text-[11px]">Select a completed visit to view procedures and clinical notes</p>
                  </div>
                  <span className="text-[#1a8a7a] text-[12px] font-medium">
                    {visitList.length} recorded visits
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#e7efee] bg-[#f7faf9] text-[12px] font-bold text-[#7d9290]">
                        <th className="py-3 px-5">DATE</th>
                        <th className="py-3 px-5">SERVICE</th>
                        <th className="py-3 px-5">DENTIST</th>
                        <th className="py-3 px-5 text-center">STATUS</th>
                        <th className="py-3 px-5">PRICE</th>
                        <th className="py-3 px-5 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf3f2] text-[13px]">
                      {visitList.map((visit) => (
                        <tr
                          key={visit.id}
                          onClick={() => setSelectedVisit(visit)}
                          className="hover:bg-[#f8fbfa] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-5 text-[#102f2e] font-semibold whitespace-nowrap">
                            {visit.date}
                          </td>
                          <td className="py-3.5 px-5 text-[#315451] font-medium">
                            {visit.service}
                          </td>
                          <td className="py-3.5 px-5 text-[#7d9290]">
                            {visit.dentist}
                          </td>
                          <td className="py-3.5 px-5 text-center">
                            <span className="inline-block bg-[#ddf4e7] text-[#21835d] text-[10px] font-semibold px-[8px] py-[4px] rounded-[10px]">
                              {visit.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-[#102f2e] font-semibold">
                            {visit.price}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedVisit(visit);
                              }}
                              className="text-[#1a8a7a] hover:underline font-medium text-[12px]"
                            >
                              View Record →
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* ── Detailed Visit Record View (Figma 1490:22529) ── */
              <div className="w-full flex flex-col gap-4">
                {/* Back to Visit History Link */}
                <div className="py-[4px]">
                  <button
                    type="button"
                    onClick={() => setSelectedVisit(null)}
                    className="text-[#197c78] hover:text-[#125855] text-[12px] font-medium leading-[16px] transition-colors cursor-pointer select-none"
                  >
                    ← Back to visit history
                  </button>
                </div>

                {/* Article Card: VISIT RECORD (Figma 1490:22235) */}
                <div className="bg-white border border-[#dfeae8] rounded-[14px] p-5 sm:px-[22px] sm:py-[20px] shadow-[0px_3px_5px_0px_rgba(36,95,89,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-col">
                    <span className="text-[#1a8a7a] text-[12px] font-medium uppercase tracking-wider">
                      VISIT RECORD
                    </span>
                    <h2 className="text-[#102f2e] text-[18px] font-semibold leading-[28px] mt-1">
                      {selectedVisit.service}
                    </h2>
                    <p className="text-[#7d9290] text-[10px] leading-[16px] mt-0.5">
                      {selectedVisit.date} · {selectedVisit.dentist}
                    </p>
                  </div>

                  <div className="flex items-center gap-[10px] shrink-0 self-start sm:self-center">
                    {/* Status Pill */}
                    <div className="bg-[#ddf4e7] px-[8px] py-[4px] rounded-[10px]">
                      <span className="text-[#21835d] text-[10px] font-semibold leading-[10.5px]">
                        {selectedVisit.status}
                      </span>
                    </div>

                    {/* Print Record Button (Figma 1490:22252) */}
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="bg-white border border-[#d6e6e4] rounded-[9px] min-h-[36px] px-[14px] flex items-center justify-center gap-[7px] text-[#416563] text-[9px] font-semibold leading-[13.5px] hover:bg-[#f7faf9] transition-colors cursor-pointer select-none"
                    >
                      <img src={figmaPrintIcon} alt="" className="size-[14px]" />
                      <span>Print record</span>
                    </button>
                  </div>
                </div>

                {/* Grid 2 Columns: Appointment Details & Procedures Performed */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-[14px]">
                  {/* Card 1: Appointment details (Figma 1490:22259) */}
                  <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col overflow-hidden">
                    <div className="border-b border-[#edf3f2] px-[18px] py-[16px] min-h-[67px] flex flex-col justify-center">
                      <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[28px]">
                        Appointment details
                      </h3>
                      <p className="text-[#7d9290] text-[10px] leading-[16px] mt-0.5">
                        Visit metadata and classification
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-x-[20px] gap-y-[16px] p-[21px] flex-1">
                      <div>
                        <span className="text-[#94a5a2] text-[12px] font-medium leading-[16px] block">Date</span>
                        <p className="text-[#3f6562] text-[14px] font-semibold leading-[20px] mt-1">{selectedVisit.date}</p>
                      </div>
                      <div>
                        <span className="text-[#94a5a2] text-[12px] font-medium leading-[16px] block">Treating dentist</span>
                        <p className="text-[#3f6562] text-[14px] font-semibold leading-[20px] mt-1">{selectedVisit.dentist}</p>
                      </div>
                      <div>
                        <span className="text-[#94a5a2] text-[12px] font-medium leading-[16px] block">Duration</span>
                        <p className="text-[#3f6562] text-[14px] font-semibold leading-[20px] mt-1">{selectedVisit.duration}</p>
                      </div>
                      <div>
                        <span className="text-[#94a5a2] text-[12px] font-medium leading-[16px] block">Appointment source</span>
                        <p className="text-[#3f6562] text-[14px] font-semibold leading-[20px] mt-1">{selectedVisit.source}</p>
                      </div>
                      <div>
                        <span className="text-[#94a5a2] text-[12px] font-medium leading-[16px] block">Area / tooth</span>
                        <p className="text-[#3f6562] text-[14px] font-semibold leading-[20px] mt-1">{selectedVisit.area}</p>
                      </div>
                      <div>
                        <span className="text-[#94a5a2] text-[12px] font-medium leading-[16px] block">Total charge</span>
                        <p className="text-[#3f6562] text-[14px] font-semibold leading-[20px] mt-1">{selectedVisit.price}</p>
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Procedures performed (Figma 1490:22307) */}
                  <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col overflow-hidden">
                    <div className="border-b border-[#edf3f2] px-[18px] py-[16px] min-h-[67px] flex flex-col justify-center">
                      <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[28px]">
                        Procedures performed
                      </h3>
                      <p className="text-[#7d9290] text-[10px] leading-[16px] mt-0.5">
                        Services recorded during this visit
                      </p>
                    </div>

                    <div className="p-[18px] flex flex-col divide-y divide-[#edf2f1] flex-1">
                      {selectedVisit.procedures.map((proc, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between py-[12px] first:pt-1 last:pb-1"
                        >
                          <div className="flex items-center gap-[9px]">
                            <div className="bg-[#e1f3f1] size-[24px] rounded-[7px] flex items-center justify-center shrink-0">
                              <span className="text-[#187e78] text-[7px] font-bold leading-[10.5px]">
                                {idx + 1}
                              </span>
                            </div>
                            <span className="text-[#456562] text-[14px] font-semibold leading-[20px]">
                              {proc}
                            </span>
                          </div>
                          <img src={figmaCheckProcedure} alt="done" className="size-[14px] shrink-0" />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card 3: Treatment notes & Follow-up (Figma 1490:22339) - Spans 2 columns */}
                  <div className="lg:col-span-2 bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col overflow-hidden">
                    <div className="border-b border-[#edf3f2] px-[18px] py-[16px] min-h-[67px] flex flex-col justify-center">
                      <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[28px]">
                        Treatment notes
                      </h3>
                      <p className="text-[#7d9290] text-[10px] leading-[16px] mt-0.5">
                        Clinical record by {selectedVisit.dentist}
                      </p>
                    </div>

                    <div className="p-[18px] flex flex-col gap-[14px]">
                      {/* Clinical record cyan box (Figma 1490:22347) */}
                      <div className="bg-[#eef8f7] rounded-[10px] p-[14px] flex items-start gap-[11px]">
                        <img src={figmaNoteIcon} alt="" className="size-[18px] shrink-0 mt-0.5" />
                        <p className="text-[#496966] text-[14px] font-normal leading-[20px]">
                          {selectedVisit.notes}
                        </p>
                      </div>

                      {/* Follow-up warm box (Figma 1490:22353) */}
                      <div className="bg-[#fffaf1] border border-[#eadfc8] rounded-[10px] p-[14px] flex flex-col">
                        <span className="text-[#a56e2a] text-[12px] font-bold leading-[16px]">
                          Follow-up
                        </span>
                        <p className="text-[#6d746b] text-[14px] font-normal leading-[20px] mt-1.5">
                          {selectedVisit.followUp}
                        </p>
                      </div>

                      {/* Add factual treatment note form — Dentist only (Figma 1508:20333) */}
                      {canWriteClinicalNotes ? (
                        <div className="border-t border-[#e9f0ef] pt-[15px] flex flex-col gap-[10px]">
                          <label className="text-[#102f2e] text-[12px] font-bold leading-[16px]">
                            Add a factual treatment note
                          </label>
                          <textarea
                            rows={3}
                            value={visitNoteInput}
                            onChange={(e) => setVisitNoteInput(e.target.value)}
                            placeholder="Document treatment provided and relevant observations..."
                            className="w-full bg-[#fbfdfd] border border-[#dbe8e6] rounded-[9px] p-[11px] text-[12px] text-[#315451] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] transition-colors resize-none"
                          />
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={handleSaveVisitNote}
                              className="h-[40px] px-[15px] rounded-[10px] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_0px_rgba(36,140,135,0.18)] border border-[#218f8a] hover:opacity-95 transition-all cursor-pointer"
                              style={{
                                backgroundImage:
                                  'linear-gradient(158.26deg, rgb(22, 133, 128) 0%, rgb(85, 198, 194) 100%)',
                              }}
                            >
                              Save Note
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="border-t border-[#e9f0ef] pt-[12px]">
                          <p className="text-[#7d9290] text-[11px] leading-[16px]">
                            Read-only · Only dentists can write treatment notes for patients.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 3: TREATMENT NOTES (Figma 1507:20104)
        ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'treatment' && (
          <div className="w-full flex flex-col gap-4">
            <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] w-full flex flex-col overflow-hidden">
              {/* Header Container (Figma 1501:20025) */}
              <div className="border-b border-[#edf3f2] px-[18px] py-[16px] min-h-[67px] flex flex-col justify-center">
                <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[28px]">
                  Treatment notes
                </h3>
                <p className="text-[#7d9290] text-[10px] leading-[16px] mt-0.5">
                  Clinical notes and follow-up observations
                </p>
              </div>

              {/* Timeline Container (Figma 1501:20034 / 1506:20091) */}
              <div className="p-5 sm:p-[20px] flex flex-col">
                <div className="flex flex-col ml-[6px]">
                  {treatmentNotes.map((item) => (
                    <div
                      key={item.id}
                      className="border-l-[0.667px] border-[#cde3e1] pl-[25px] py-[12px] relative first:pt-2 last:pb-2"
                    >
                      {/* Teal Dot Marker with Ring */}
                      <div
                        className="absolute bg-[#42b4af] border-2 border-white rounded-[4.5px] size-[9px] shadow-[0px_0px_0px_1px_#42b4af] left-[-5px] top-[16px]"
                        aria-hidden="true"
                      />

                      <div className="flex flex-col">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#102f2e] text-[14px] font-bold leading-[20px]">
                            {item.doctor}
                          </span>
                          {canWriteClinicalNotes && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTimelineNote(item.id)}
                              className="text-[#98aba0] hover:text-[#d6524c] text-[11px] font-medium p-1 transition-colors cursor-pointer"
                              title="Delete note"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                        <span className="text-[#7d9290] text-[10px] leading-[16px] mt-0.5">
                          {item.date}
                        </span>
                        <p className="text-[#3f6562] text-[11px] font-normal leading-[16px] mt-[7px]">
                          {item.note}
                        </p>
                      </div>
                    </div>
                  ))}

                  {treatmentNotes.length === 0 && (
                    <div className="py-8 px-4 text-center bg-[#fbfdfd] border border-dashed border-[#dbe8e6] rounded-[10px] my-2">
                      <p className="text-[#3f6562] text-[13px] font-semibold">No treatment notes yet</p>
                      <p className="text-[#7d9290] text-[11px] mt-1">
                        {canWriteClinicalNotes
                          ? 'Use the form below to document your first clinical observation for this patient.'
                          : 'Clinical observations recorded by the attending dentist will appear here.'}
                      </p>
                    </div>
                  )}
                </div>

                {/* Add new clinical observation input — Dentist only */}
                {canWriteClinicalNotes ? (
                  <div className="mt-6 pt-5 border-t border-[#edf3f2] flex flex-col gap-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-[#102f2e] text-[12px] font-bold">
                        Add Clinical Observation
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#7d9290] text-[11px] whitespace-nowrap">Clinician:</span>
                        <input
                          type="text"
                          value={clinicianName}
                          onChange={(e) => setClinicianName(e.target.value)}
                          placeholder="Dr. Full Name"
                          className="bg-[#fbfdfd] border border-[#dbe8e6] rounded-[6px] px-2.5 py-1 text-[11px] font-semibold text-[#102f2e] focus:outline-none focus:border-[#1a8a7a]"
                        />
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={5000}
                      value={newTimelineNote}
                      onChange={(e) => {
                        setNewTimelineNote(e.target.value);
                        if (noteError) setNoteError('');
                      }}
                      placeholder="Document clinical observations, diagnosis, or patient remarks..."
                      className="w-full bg-[#fbfdfd] border border-[#dbe8e6] rounded-[9px] p-[11px] text-[12px] text-[#315451] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] transition-colors resize-none"
                    />
                    {noteError && (
                      <p className="text-[11px] text-rose-600 font-medium">{noteError}</p>
                    )}
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={isSavingNote}
                        onClick={handleAddTimelineNote}
                        className="h-[40px] px-[16px] rounded-[10px] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_0px_rgba(36,140,135,0.18)] border border-[#218f8a] hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundImage:
                            'linear-gradient(158.26deg, rgb(22, 133, 128) 0%, rgb(85, 198, 194) 100%)',
                        }}
                      >
                        {isSavingNote ? 'Saving...' : 'Post Note'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 pt-4 border-t border-[#edf3f2]">
                    <p className="text-[#7d9290] text-[11px] leading-[16px]">
                      Read-only view · Only dentists can write clinical treatment notes for patients.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
