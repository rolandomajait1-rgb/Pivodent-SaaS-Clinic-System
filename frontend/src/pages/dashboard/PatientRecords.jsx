import { useState, useEffect, useMemo, useCallback } from 'react';
import { getPatients, createPatient } from '../../api';
import PatientDetailView from '../../components/patients/PatientDetailView';
import { useNotifications } from '../../context/NotificationContext';
import { patientSchema, validateWithSchema } from '../../validation/schemas';
import {
  MagnifyingGlass,
  X,
  User,
  Phone,
  CircleNotch,
  Check,
} from '@phosphor-icons/react';

// Date Formatter Helper matching Figma e.g. "12 June 2026"
const formatVisitDate = (dateString) => {
  if (!dateString) return 'No previous visit';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    const day = d.getDate();
    const month = d.toLocaleDateString('en-US', { month: 'long' });
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return dateString;
  }
};

const getInitials = (name) => {
  if (!name) return 'PT';
  const parts = name.trim().split(' ').filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export default function PatientRecords({ clinicId, user, selectedPatient: propSelectedPatient, setSelectedPatient: propSetSelectedPatient }) {
  const { showToast } = useNotifications();

  const [patients, setPatients] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('All'); // 'All' | 'New' | 'Returning'

  const [internalSelectedPatient, setInternalSelectedPatient] = useState(null);
  const selectedPatient = propSelectedPatient !== undefined ? propSelectedPatient : internalSelectedPatient;
  const setSelectedPatient = propSetSelectedPatient || setInternalSelectedPatient;

  const [showAddModal, setShowAddModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newGender, setNewGender] = useState('Female');
  const [newAge, setNewAge] = useState('');
  const [newMedicalNotes, setNewMedicalNotes] = useState('');
  const [newAssignedDoctor, setNewAssignedDoctor] = useState('Dr. Park');
  const [formErrors, setFormErrors] = useState({});

  const fetchPatientList = useCallback(async () => {
    try {
      const data = await getPatients();
      setPatients(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching patients:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setIsLoading(true);
      await fetchPatientList();
      if (active) setIsLoading(false);
    };
    load();
    return () => {
      active = false;
    };
  }, [fetchPatientList, clinicId]);

  const enrichedPatients = useMemo(() => {
    const fallbackDoctors = ['Dr. Park', 'Dr. Lee', 'Dr. Ahmed', 'Dr. Chen', 'Dr. Kim', 'Dr. Nguyen'];

    return patients.map((p, idx) => {
      const visits = p.appointments || [];
      const visitCount = typeof p.appointments_count === 'number' ? p.appointments_count : visits.length;

      const isReturning = visitCount > 1 || p.is_returning === true || p.patient_type === 'returning';
      const patientType = isReturning ? 'Returning' : 'New';

      let lastVisitDate = 'No previous visit';
      if (visits.length > 0 && visits[0].appointment_date) {
        lastVisitDate = formatVisitDate(visits[0].appointment_date);
      } else if (visitCount > 0 && p.created_at) {
        lastVisitDate = formatVisitDate(p.created_at);
      }

      let dentist = p.assigned_doctor;
      if (!dentist && visits.length > 0) {
        dentist = visits[0].approver?.user?.name || visits[0].approver?.name || visits[0].doctor_name;
      }
      if (!dentist) {
        dentist = fallbackDoctors[idx % fallbackDoctors.length];
      }

      const referenceCode =
        p.reference_number ||
        p.patient_code ||
        `PV-${String(1000 + (Number(p.id) || idx + 1)).slice(-4)}`;

      return {
        ...p,
        visitCount,
        isReturning,
        patientType,
        lastVisitDate,
        dentistAssigned: dentist,
        referenceCode,
      };
    });
  }, [patients]);

  const filteredPatients = useMemo(() => {
    return enrichedPatients.filter((p) => {
      const q = searchTerm.toLowerCase().trim();
      const name = (p.full_name || '').toLowerCase();
      const phone = (p.contact_number || '').toLowerCase();
      const ref = (p.referenceCode || '').toLowerCase();
      const dentist = (p.dentistAssigned || '').toLowerCase();
      const matchesSearch = !q || name.includes(q) || phone.includes(q) || ref.includes(q) || dentist.includes(q);

      const matchesType =
        typeFilter === 'All' ||
        (typeFilter === 'New' && !p.isReturning) ||
        (typeFilter === 'Returning' && p.isReturning);

      return matchesSearch && matchesType;
    });
  }, [enrichedPatients, searchTerm, typeFilter]);

  const handleCreatePatient = async (e) => {
    e.preventDefault();
    setFormErrors({});

    const check = validateWithSchema(patientSchema, {
      full_name: newFullName,
      contact_number: newPhone,
      email: newEmail,
      address: newAddress,
      gender: newGender,
      age: newAge,
      medical_history: newMedicalNotes,
    });

    if (!check.success) {
      setFormErrors(check.errors);
      showToast(Object.values(check.errors)[0] || 'Please fix the highlighted fields.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      await createPatient({
        full_name: check.data.full_name,
        contact_number: check.data.contact_number,
        email: check.data.email || null,
        address: check.data.address || null,
        gender: check.data.gender || newGender,
        age: check.data.age !== '' ? parseInt(check.data.age, 10) : null,
        medical_history: check.data.medical_history || 'None',
        assigned_doctor: newAssignedDoctor,
      });

      showToast(`Patient ${check.data.full_name} registered successfully!`, 'success');
      setNewFullName('');
      setNewPhone('');
      setNewEmail('');
      setNewAddress('');
      setNewAge('');
      setNewMedicalNotes('');
      setFormErrors({});
      setShowAddModal(false);
      await fetchPatientList();
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setFormErrors(err.fieldErrors);
      }
      showToast(err.message || 'Failed to create patient record.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (selectedPatient) {
    return (
      <PatientDetailView
        patient={selectedPatient}
        user={user}
        onBack={() => setSelectedPatient(null)}
      />
    );
  }

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[#f3f8f7] p-4 md:px-[20px] md:py-[15px] overflow-x-hidden"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* ── Main White Card Container (Figma 1460:20022) ── */}
      <div className="bg-white border border-[#dfeae8] rounded-[10px] py-[15px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col w-full flex-1 overflow-hidden">
        {/* ── Search Bar & Filter Tabs Row (Figma 1460:20429) ── */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-[15px] px-[15px] pb-[15px] w-full">
          {/* Search Input (Figma 1402:20437) */}
          <div className="flex-1 bg-[#f9fbfb] border border-[#e0eae9] rounded-[10px] h-[40px] px-[12px] flex items-center gap-[8px] focus-within:border-[#1a8a7a] transition-colors">
            <MagnifyingGlass size={17} color="#9aabaa" className="shrink-0" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search patients, appointments..."
              className="w-full bg-transparent border-none text-[14px] text-[#315451] placeholder-[#9aabaa] focus:outline-none leading-[20px]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="p-1 text-[#9aabaa] hover:text-[#102f2e] rounded-full cursor-pointer"
              >
                <X size={14} weight="bold" />
              </button>
            )}
          </div>

          {/* All / New / Returning Segmented Tabs (Figma 1460:20430) */}
          <div className="bg-[#e0eeeb] flex items-center p-[5px] rounded-[8px] shrink-0 self-start sm:self-auto">
            {['All', 'New', 'Returning'].map((tab) => {
              const isActive = typeFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTypeFilter(tab)}
                  className={`h-[34px] px-[11px] py-[5px] rounded-[6px] text-[12px] font-medium leading-[16px] transition-all cursor-pointer select-none ${
                    isActive
                      ? 'bg-white text-[#1a8a7a] shadow-[0px_1px_2.5px_rgba(36,75,71,0.13)]'
                      : 'text-[#7d9290] hover:text-[#102f2e]'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Table Container ── */}
        <div className="w-full overflow-x-auto flex-1 flex flex-col">
          <div className="min-w-[780px] w-full flex flex-col flex-1">
            {/* Table Heading Row (Figma 1465:20471) */}
            <div className="grid grid-cols-5 h-[50px] border-y border-[#e7efee] bg-[#f7faf9] shrink-0">
              {['PATIENT', 'CLASSIFICATION', 'CONTACT', 'LAST VISIT', 'NO. OF VISITS'].map((heading) => (
                <div
                  key={heading}
                  className="flex items-center justify-center px-[15px] py-[11px]"
                >
                  <span className="text-[#7d9290] text-[13px] md:text-[14px] font-bold leading-[20px] whitespace-nowrap">
                    {heading}
                  </span>
                </div>
              ))}
            </div>

            {/* Table Body Rows */}
            {isLoading ? (
              <div className="w-full flex flex-col items-center justify-center py-20 text-[#7d9290] gap-2">
                <CircleNotch size={28} weight="bold" className="animate-spin text-[#1a8a7a]" />
                <p className="text-[12px]">Loading patient records...</p>
              </div>
            ) : filteredPatients.length === 0 ? (
              <div className="w-full flex-1 flex flex-col items-center justify-center text-center py-24 sm:py-36 px-4 gap-3">
                <p className="text-[14px] font-normal leading-[20px] text-[#315451]">
                  No patient record found.
                </p>
                {!searchTerm && typeFilter === 'All' && (
                  <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className="px-4 py-2 rounded-[8px] text-[12px] font-semibold text-white bg-[#1a8a7a] hover:bg-[#146e61] transition-colors cursor-pointer"
                  >
                    + Register Patient
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col w-full">
                {filteredPatients.map((patient) => {
                  const initials = getInitials(patient.full_name);
                  const isReturning = patient.isReturning;

                  return (
                    <div
                      key={patient.id}
                      onClick={() => setSelectedPatient(patient)}
                      className="grid grid-cols-5 items-center py-[6px] min-h-[62px] border-b border-[#edf3f2] last:border-b-0 hover:bg-[#f8fbfa] transition-colors cursor-pointer select-none"
                    >
                      {/* Col 1: PATIENT (Avatar + Name + Reference) */}
                      <div className="flex items-center justify-center px-[12px] py-[6px] min-w-0">
                        <div className="flex items-center gap-[10px] w-[175px] max-w-full">
                          <div className="bg-[#f2fffb] border border-[#c8e5d2] rounded-[9px] size-[38px] flex items-center justify-center shrink-0">
                            <span className="text-[#3f6562] text-[10px] font-bold leading-[16px]">
                              {initials}
                            </span>
                          </div>
                          <div className="flex flex-col items-start gap-[2px] min-w-0">
                            <span className="text-[#102f2e] text-[14px] font-normal leading-[20px] truncate max-w-full">
                              {patient.full_name || 'Walk-in Patient'}
                            </span>
                            <span className="text-[#315451] text-[10px] font-bold leading-[16px] truncate max-w-full">
                              {patient.referenceCode}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Col 2: CLASSIFICATION (Figma 1466:20510) */}
                      <div className="flex items-center justify-center px-[10px] py-[6px]">
                        <span
                          className={`inline-flex items-center px-[8px] py-[5px] rounded-[5px] text-[14px] font-semibold leading-[20px] whitespace-nowrap ${
                            isReturning
                              ? 'bg-[#abf8cc] text-[#23815e]'
                              : 'bg-[#c3f2ff] text-[#5874a3]'
                          }`}
                        >
                          {isReturning ? 'Returning' : 'New'}
                        </span>
                      </div>

                      {/* Col 3: CONTACT */}
                      <div className="flex items-center justify-center px-[10px] py-[6px]">
                        <span className="text-[#315451] text-[14px] font-normal leading-[20px] whitespace-nowrap">
                          {patient.contact_number || '—'}
                        </span>
                      </div>

                      {/* Col 4: LAST VISIT */}
                      <div className="flex items-center justify-center px-[10px] py-[6px]">
                        <span className="text-[#315451] text-[14px] font-normal leading-[20px] whitespace-nowrap">
                          {patient.lastVisitDate}
                        </span>
                      </div>

                      {/* Col 5: NO. OF VISITS */}
                      <div className="flex items-center justify-center px-[10px] py-[6px]">
                        <span className="text-[#315451] text-[14px] font-normal leading-[20px] whitespace-nowrap">
                          {patient.visitCount}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── ADD NEW PATIENT MODAL (PIVODENT FIGMA DESIGN) ── */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex items-center justify-center p-4 animate-in fade-in duration-150"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="bg-white border border-[#dfeae8] rounded-[14px] p-[26px] sm:p-[28px] w-full max-w-[500px] shadow-[0px_22px_60px_0px_rgba(23,61,57,0.25)] relative flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="absolute right-[18px] top-[14px] text-[#839896] hover:text-[#102f2e] text-[28px] leading-[28px] cursor-pointer transition-colors"
              aria-label="Close"
            >
              ×
            </button>

            {/* Clean White Modal Header */}
            <div className="pr-7">
              <span className="text-[#1a8a7a] text-[9.5px] font-bold tracking-[1.15px] uppercase leading-[14px]">
                New Patient
              </span>
              <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[26px] pt-[3px]">
                Register new patient
              </h3>
              <p className="text-[#7d9290] text-[12px] leading-[18px] mt-[2px]">
                Add a patient profile to your clinic directory.
              </p>
            </div>

            <form onSubmit={handleCreatePatient} noValidate className="flex flex-col pt-[20px] gap-[14px]">
              {/* Full Name */}
              <div className="flex flex-col gap-[6px]">
                <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                  Full name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User size={15} className="absolute left-[12px] top-1/2 -translate-y-1/2 text-[#9aabaa] pointer-events-none" />
                  <input
                    required
                    type="text"
                    maxLength={150}
                    value={newFullName}
                    onChange={(e) => {
                      setNewFullName(e.target.value);
                      if (formErrors.full_name) setFormErrors((p) => ({ ...p, full_name: '' }));
                    }}
                    placeholder="e.g. Maria Santos"
                    className={`w-full bg-[#fbfdfd] border min-h-[39px] pl-[34px] pr-[12px] rounded-[9px] text-[12.5px] text-[#102f2e] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] focus:bg-white transition-colors ${
                      formErrors.full_name ? 'border-rose-400' : 'border-[#dbe8e6]'
                    }`}
                  />
                </div>
                {formErrors.full_name && (
                  <p className="text-[11px] text-rose-600 font-medium">{formErrors.full_name}</p>
                )}
              </div>

              {/* Contact Number & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[14px]">
                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                    Contact number <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone size={15} className="absolute left-[12px] top-1/2 -translate-y-1/2 text-[#9aabaa] pointer-events-none" />
                    <input
                      required
                      type="tel"
                      maxLength={25}
                      value={newPhone}
                      onChange={(e) => {
                        setNewPhone(e.target.value);
                        if (formErrors.contact_number) setFormErrors((p) => ({ ...p, contact_number: '' }));
                      }}
                      placeholder="+63 912 345 6789"
                      className={`w-full bg-[#fbfdfd] border min-h-[39px] pl-[34px] pr-[12px] rounded-[9px] text-[12.5px] text-[#102f2e] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] focus:bg-white transition-colors ${
                        formErrors.contact_number ? 'border-rose-400' : 'border-[#dbe8e6]'
                      }`}
                    />
                  </div>
                  {formErrors.contact_number && (
                    <p className="text-[11px] text-rose-600 font-medium">{formErrors.contact_number}</p>
                  )}
                </div>

                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                    Email address <span className="text-[#a6b7b5]">(optional)</span>
                  </label>
                  <input
                    type="email"
                    maxLength={255}
                    value={newEmail}
                    onChange={(e) => {
                      setNewEmail(e.target.value);
                      if (formErrors.email) setFormErrors((p) => ({ ...p, email: '' }));
                    }}
                    placeholder="patient@email.com"
                    className={`w-full bg-[#fbfdfd] border min-h-[39px] px-[12px] rounded-[9px] text-[12.5px] text-[#102f2e] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] focus:bg-white transition-colors ${
                      formErrors.email ? 'border-rose-400' : 'border-[#dbe8e6]'
                    }`}
                  />
                  {formErrors.email && (
                    <p className="text-[11px] text-rose-600 font-medium">{formErrors.email}</p>
                  )}
                </div>
              </div>

              {/* Gender, Age & Assigned Dentist */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-[12px]">
                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                    Gender
                  </label>
                  <select
                    value={newGender}
                    onChange={(e) => setNewGender(e.target.value)}
                    className="w-full bg-[#fbfdfd] border border-[#dbe8e6] min-h-[39px] px-[10px] rounded-[9px] text-[12.5px] text-[#102f2e] focus:outline-none focus:border-[#1a8a7a] focus:bg-white cursor-pointer transition-colors"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                    Age
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={newAge}
                    onChange={(e) => setNewAge(e.target.value)}
                    placeholder="28"
                    className="w-full bg-[#fbfdfd] border border-[#dbe8e6] min-h-[39px] px-[12px] rounded-[9px] text-[12.5px] text-[#102f2e] placeholder-[#9aabaa] focus:outline-none focus:border-[#1a8a7a] focus:bg-white transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-[6px]">
                  <label className="text-[#7d9290] text-[11px] font-medium leading-[16px]">
                    Assigned dentist
                  </label>
                  <select
                    value={newAssignedDoctor}
                    onChange={(e) => setNewAssignedDoctor(e.target.value)}
                    className="w-full bg-[#fbfdfd] border border-[#dbe8e6] min-h-[39px] px-[10px] rounded-[9px] text-[12.5px] text-[#102f2e] focus:outline-none focus:border-[#1a8a7a] focus:bg-white cursor-pointer transition-colors"
                  >
                    <option value="Dr. Park">Dr. Park</option>
                    <option value="Dr. Lee">Dr. Lee</option>
                    <option value="Dr. Ahmed">Dr. Ahmed</option>
                    <option value="Dr. Chen">Dr. Chen</option>
                    <option value="Dr. Kim">Dr. Kim</option>
                    <option value="Dr. Nguyen">Dr. Nguyen</option>
                  </select>
                </div>
              </div>

              {/* Right-Aligned Pivodent Footer */}
              <div className="border-t border-[#e9f0ef] pt-[17px] mt-[8px] flex items-center justify-end gap-[8px]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="bg-white border border-[#d6e6e4] rounded-[10px] h-[39px] px-[16px] text-[#3f6562] text-[13px] font-semibold hover:bg-[#f7faf9] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-[#004E47] hover:bg-[#003a35] rounded-[10px] h-[39px] px-[18px] text-white text-[13px] font-semibold shadow-[0_4px_12px_rgba(0,78,71,0.18)] transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
                >
                  {isSubmitting ? (
                    <span>Saving...</span>
                  ) : (
                    <>
                      <Check size={14} weight="bold" />
                      <span>Save Patient</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
