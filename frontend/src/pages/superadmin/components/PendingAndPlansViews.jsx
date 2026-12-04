import superadminAssets from '../../../assets/superadmin';
import { normalizePlanFeaturesList } from '../utils/superadminHelpers';

export function ExpiringTrialsCard({
  expiringTrials = [],
  isRunningTrialSweep,
  onRunTrialSweep,
  onManageClinicById,
}) {
  return (
    <section className="bg-white border border-[#dce8e6] rounded-[12px] px-[18px] shadow-[0px_2px_5px_rgba(35,76,70,0.03)] w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 py-[14px] border-b border-[#e9f0ef]">
        <div className="flex flex-col items-start">
          <h2 className="text-[#104645] text-[15px] font-semibold leading-[22px]">
            Active &amp; expiring trials
          </h2>
          <p className="pt-[2px] text-[#7d9290] text-[12px] font-normal leading-[16px]">
            Monitor trial expiration timelines and sweep overdue trial accounts
          </p>
        </div>
        <button
          type="button"
          onClick={onRunTrialSweep}
          disabled={isRunningTrialSweep}
          className="border border-[#dce8e6] bg-[#f8fbfa] rounded-[8px] px-[12px] py-[7px] text-[#1a8a7a] text-[12px] font-semibold cursor-pointer hover:bg-[#edf7f5] transition-colors disabled:opacity-50"
        >
          {isRunningTrialSweep ? 'Running sweep...' : 'Run trial sweep'}
        </button>
      </div>

      <div className="flex flex-col w-full">
        {expiringTrials.length === 0 ? (
          <div className="py-[24px] text-center text-[#7d9290] text-[13px]">
            No active trial accounts at the moment.
          </div>
        ) : (
          expiringTrials.map((trial, idx) => {
            const urgent = Number(trial.days_left) <= 3;
            return (
              <div
                key={trial.id}
                className={`flex flex-wrap items-center justify-between gap-3 py-[12px] ${
                  idx < expiringTrials.length - 1 ? 'border-b border-[#e9f0ef]' : ''
                }`}
              >
                <div className="flex flex-col items-start min-w-0">
                  <p className="text-[#104645] text-[14px] font-medium leading-[20px]">
                    {trial.clinic_name}
                  </p>
                  <p className="text-[#7d9290] text-[12px] leading-[16px]">
                    {trial.owner_name} · {trial.plan_name}
                    {trial.trial_ends_at ? ` · Ends ${trial.trial_ends_at}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-[8px]">
                  <span
                    className={`inline-flex items-center px-[10px] py-[4px] rounded-full text-[11px] font-bold ${
                      urgent
                        ? 'bg-[#fde9e7] text-[#b44f49]'
                        : 'bg-[#e6eef9] text-[#5574a6]'
                    }`}
                  >
                    {trial.days_left === 0
                      ? 'Expires today'
                      : `${trial.days_left}d left`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onManageClinicById(trial.id)}
                    className="border border-[#dce8e6] rounded-[8px] px-[10px] py-[6px] text-[#3f6562] text-[11px] font-semibold cursor-pointer hover:bg-[#f2f7f6]"
                  >
                    Extend / Manage
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

export function PendingApplicationsView({
  pendingApplications = [],
  onApprove,
  onRejectClick,
  PlanBadge,
  StatusBadge,
}) {
  return (
    <div className="flex flex-col gap-[16px] p-[20px] w-full">
      <div className="bg-white border border-[#dce8e6] rounded-[12px] overflow-x-auto w-full shadow-[0px_2px_5px_rgba(35,76,70,0.03)]">
        <table className="w-full min-w-[820px] border-collapse">
          <thead>
            <tr className="bg-[#f4f8f7]">
              <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase">
                Clinic
              </th>
              <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase">
                Applicant / Owner
              </th>
              <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase">
                Requested Plan
              </th>
              <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase">
                Status
              </th>
              <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase">
                Submitted
              </th>
              <th className="text-left px-[16px] py-[12px] text-[#6d8581] text-[11px] font-bold tracking-[0.04em] uppercase">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {pendingApplications.length === 0 ? (
              <tr className="border-t border-[#e8efee]">
                <td colSpan={6} className="py-[40px] text-center text-[#7d9290] text-[13px]">
                  No pending clinic applications right now.
                </td>
              </tr>
            ) : (
              pendingApplications.map((app) => (
                <tr
                  key={app.id}
                  className="border-t border-[#e8efee] hover:bg-[#fafdfc] transition-colors"
                >
                  <td className="px-[16px] py-[13px] align-middle">
                    <p className="text-[#104645] text-[14px] font-semibold leading-[20px]">
                      {app.clinic_name}
                    </p>
                    <p className="pt-[2px] text-[#7d9290] text-[12px] leading-[16px]">
                      {app.address || 'Metro Manila, PH'}
                    </p>
                  </td>
                  <td className="px-[16px] py-[13px] align-middle">
                    <p className="text-[#104645] text-[13px] font-medium leading-[18px]">
                      {app.owner_name || 'Applicant'}
                    </p>
                    <p className="pt-[2px] text-[#7d9290] text-[12px] leading-[16px]">
                      {app.email}
                      {app.contact_number ? ` · ${app.contact_number}` : ''}
                    </p>
                  </td>
                  <td className="px-[16px] py-[13px] align-middle">
                    <PlanBadge plan={app.requested_plan} code={app.plan_code} />
                  </td>
                  <td className="px-[16px] py-[13px] align-middle">
                    <StatusBadge status="pending" />
                  </td>
                  <td className="px-[16px] py-[13px] align-middle text-[#718884] text-[12px]">
                    {app.created_at || '—'}
                  </td>
                  <td className="px-[16px] py-[13px] align-middle">
                    <div className="flex items-center gap-[8px]">
                      <button
                        type="button"
                        onClick={() => onApprove(app)}
                        className="bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border border-[#218f8a] rounded-[8px] px-[12px] py-[6px] text-white text-[12px] font-semibold cursor-pointer hover:brightness-110 transition-all"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectClick(app)}
                        className="bg-[#fff7f6] border border-[#f1d0cd] rounded-[8px] px-[12px] py-[6px] text-[#bd534d] text-[12px] font-semibold cursor-pointer hover:bg-[#fdeceb] transition-colors"
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SubscriptionPlansView({
  plans = [],
  deletingPlanId,
  onCreatePlan,
  onEditPlan,
  onDeletePlan,
  PlanBadge,
}) {
  return (
    <div className="flex flex-col gap-[16px] p-[20px] w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[#7d9290] text-[13px]">
          Configure platform pricing tiers, seat allowances, and appointment limits.
        </p>
        <button
          type="button"
          onClick={onCreatePlan}
          className="bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border border-[#218f8a] rounded-[10px] h-[40px] px-[16px] text-white text-[13px] font-bold shadow-[0px_6px_8px_rgba(36,140,135,0.18)] cursor-pointer hover:brightness-110 transition-all"
        >
          + New Plan
        </button>
      </div>

      {plans.length === 0 ? (
        <div className="bg-white border border-[#dce8e6] rounded-[12px] p-[36px] text-center text-[#7d9290] text-[13px]">
          No subscription plans configured yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[16px] w-full">
          {plans.map((plan) => {
            const features = normalizePlanFeaturesList(plan.features);
            const isUnlimitedAppts =
              plan.appointment_limit === null || Number(plan.appointment_limit) < 0;
            const isUnlimitedStaff = plan.staff_limit === null || Number(plan.staff_limit) < 0;

            return (
              <div
                key={plan.id}
                className="bg-white border border-[#dce8e6] rounded-[12px] p-[20px] shadow-[0px_2px_5px_rgba(35,76,70,0.03)] flex flex-col justify-between gap-[16px]"
              >
                <div className="flex flex-col gap-[12px]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[#104645] text-[16px] font-bold leading-[22px]">
                        {plan.plan_name}
                      </h3>
                      <span className="text-[#7d9290] text-[11px] uppercase tracking-wider">
                        {plan.plan_code}
                      </span>
                    </div>
                    <PlanBadge plan={plan.plan_name} code={plan.plan_code} />
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[#104645] text-[28px] font-bold leading-[36px]">
                      ₱{Number(plan.monthly_price || 0).toLocaleString()}
                    </span>
                    <span className="text-[#7d9290] text-[13px]">/ month</span>
                  </div>

                  <div className="grid grid-cols-2 gap-[8px] pt-[4px]">
                    <div className="bg-[#f4f8f7] rounded-[8px] px-[12px] py-[8px]">
                      <p className="text-[#6d8581] text-[10px] font-bold uppercase tracking-[0.03em]">
                        Staff seats
                      </p>
                      <p className="text-[#104645] text-[14px] font-semibold pt-[2px]">
                        {isUnlimitedStaff ? 'Unlimited' : plan.staff_limit}
                      </p>
                    </div>
                    <div className="bg-[#f4f8f7] rounded-[8px] px-[12px] py-[8px]">
                      <p className="text-[#6d8581] text-[10px] font-bold uppercase tracking-[0.03em]">
                        Appointments / mo
                      </p>
                      <p className="text-[#104645] text-[14px] font-semibold pt-[2px]">
                        {isUnlimitedAppts ? 'Unlimited' : plan.appointment_limit}
                      </p>
                    </div>
                  </div>

                  {features.length > 0 && (
                    <ul className="flex flex-col gap-[6px] pt-[4px]">
                      {features.map((feat, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-[8px] text-[#3f6562] text-[13px] leading-[18px]"
                        >
                          <span className="text-[#1a8a7a] font-bold">✓</span>
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex items-center justify-end gap-[8px] pt-[12px] border-t border-[#e9f0ef]">
                  <button
                    type="button"
                    onClick={() => onEditPlan(plan)}
                    className="border border-[#dce8e6] rounded-[8px] px-[12px] py-[6px] text-[#3f6562] text-[12px] font-semibold cursor-pointer hover:bg-[#f2f7f6]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={deletingPlanId === plan.id}
                    onClick={() => onDeletePlan(plan)}
                    className="bg-[#fff7f6] border border-[#f1d0cd] rounded-[8px] px-[12px] py-[6px] text-[#bd534d] text-[12px] font-semibold cursor-pointer hover:bg-[#fdeceb] disabled:opacity-50"
                  >
                    {deletingPlanId === plan.id ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PlanFormModal({
  isOpen,
  editingPlan,
  planName,
  setPlanName,
  planCode,
  setPlanCode,
  planPrice,
  setPlanPrice,
  appointmentLimit,
  setAppointmentLimit,
  staffLimit,
  setStaffLimit,
  planFeatures,
  setPlanFeatures,
  planError,
  isSavingPlan,
  onClose,
  onSubmit,
}) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)]"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-[16px] p-[24px] w-full max-w-[520px] shadow-[0px_25px_25px_rgba(0,0,0,0.25)] max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-[#104645] text-[18px] font-semibold leading-[26px]">
              {editingPlan ? `Edit ${editingPlan.plan_name}` : 'Create Subscription Plan'}
            </h2>
            <p className="pt-[2px] text-[#7d9290] text-[12px]">
              Use -1 for unlimited seats or monthly appointments.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-[6px] rounded-[8px] hover:bg-[#f2f7f6] cursor-pointer"
          >
            <img src={superadminAssets.modalClose} alt="" className="size-[18px] block" />
          </button>
        </div>

        {planError && (
          <div className="mt-4 px-3 py-2 rounded-[8px] bg-[#fde9e7] text-[#b44f49] text-[12px] font-medium">
            {planError}
          </div>
        )}

        <form onSubmit={onSubmit} className="pt-[18px] flex flex-col gap-[14px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[12px]">
            <label className="flex flex-col gap-[5px]">
              <span className="text-[#496964] text-[12px] font-medium">Plan name</span>
              <input
                type="text"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="e.g. Growth"
                required
                className="h-[40px] rounded-[10px] border border-[#dce8e6] bg-[#fbfdfd] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
              />
            </label>
            <label className="flex flex-col gap-[5px]">
              <span className="text-[#496964] text-[12px] font-medium">Plan code</span>
              <input
                type="text"
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value)}
                placeholder="e.g. growth"
                required
                className="h-[40px] rounded-[10px] border border-[#dce8e6] bg-[#fbfdfd] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-[12px]">
            <label className="flex flex-col gap-[5px]">
              <span className="text-[#496964] text-[12px] font-medium">Monthly price (₱)</span>
              <input
                type="number"
                min="0"
                step="1"
                value={planPrice}
                onChange={(e) => setPlanPrice(e.target.value)}
                required
                className="h-[40px] rounded-[10px] border border-[#dce8e6] bg-[#fbfdfd] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
              />
            </label>
            <label className="flex flex-col gap-[5px]">
              <span className="text-[#496964] text-[12px] font-medium">Staff limit</span>
              <input
                type="number"
                min="-1"
                value={staffLimit}
                onChange={(e) => setStaffLimit(e.target.value)}
                className="h-[40px] rounded-[10px] border border-[#dce8e6] bg-[#fbfdfd] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
              />
            </label>
            <label className="flex flex-col gap-[5px]">
              <span className="text-[#496964] text-[12px] font-medium">Appt limit / mo</span>
              <input
                type="number"
                min="-1"
                value={appointmentLimit}
                onChange={(e) => setAppointmentLimit(e.target.value)}
                className="h-[40px] rounded-[10px] border border-[#dce8e6] bg-[#fbfdfd] px-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
              />
            </label>
          </div>

          <label className="flex flex-col gap-[5px]">
            <span className="text-[#496964] text-[12px] font-medium">
              Features (comma or newline separated)
            </span>
            <textarea
              rows={4}
              value={planFeatures}
              onChange={(e) => setPlanFeatures(e.target.value)}
              placeholder="Messenger AI Chatbot, Unlimited Patients, Automated Reminders"
              className="rounded-[10px] border border-[#dce8e6] bg-[#fbfdfd] p-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
            />
          </label>

          <div className="flex items-center justify-end gap-[8px] pt-[8px]">
            <button
              type="button"
              onClick={onClose}
              className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[16px] text-[#3f6562] text-[13px] font-bold cursor-pointer hover:bg-[#f6faf9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingPlan}
              className="bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border border-[#218f8a] rounded-[10px] h-[40px] px-[16px] text-white text-[13px] font-bold shadow-[0px_6px_8px_rgba(36,140,135,0.18)] cursor-pointer hover:brightness-110 disabled:opacity-60"
            >
              {isSavingPlan ? 'Saving...' : editingPlan ? 'Save Plan' : 'Create Plan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RejectApplicationModal({
  app,
  reason,
  setReason,
  onCancel,
  onConfirm,
}) {
  if (!app) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)]"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-[16px] p-[24px] w-full max-w-[460px] shadow-[0px_25px_25px_rgba(0,0,0,0.25)]">
        <h2 className="text-[#104645] text-[18px] font-semibold">
          Reject {app.clinic_name}?
        </h2>
        <p className="pt-[4px] text-[#7d9290] text-[12px]">
          Provide an optional reason for rejecting this clinic application.
        </p>

        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Optional rejection notes..."
          className="mt-[14px] w-full rounded-[10px] border border-[#dce8e6] bg-[#fbfdfd] p-[12px] text-[#104645] text-[13px] focus:outline-none focus:border-[#218f84]"
        />

        <div className="flex items-center justify-end gap-[8px] pt-[18px]">
          <button
            type="button"
            onClick={onCancel}
            className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[16px] text-[#3f6562] text-[13px] font-bold cursor-pointer hover:bg-[#f6faf9]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(app, reason)}
            className="bg-[#bd534d] rounded-[10px] h-[40px] px-[16px] text-white text-[13px] font-bold cursor-pointer hover:brightness-110"
          >
            Reject Application
          </button>
        </div>
      </div>
    </div>
  );
}
