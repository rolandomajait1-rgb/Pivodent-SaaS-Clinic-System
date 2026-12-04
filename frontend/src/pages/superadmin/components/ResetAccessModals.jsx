import { useState } from 'react';
import superadminAssets from '../../../assets/superadmin';

export function ResetAccessConfirmModal({ clinic, isSubmitting, onCancel, onConfirm }) {
  if (!clinic) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-access-title"
    >
      <div className="bg-white rounded-[16px] p-[24px] w-full max-w-[546px] shadow-[0px_25px_25px_rgba(0,0,0,0.25)] flex flex-col">
        <div className="flex items-start justify-between w-full">
          <div className="flex flex-col items-start">
            <h2
              id="reset-access-title"
              className="text-[#244541] text-[18px] font-semibold leading-[28px]"
            >
              Reset owner access?
            </h2>
            <p className="pt-[4px] text-[#7d9290] text-[12px] font-normal leading-[16px]">
              Confirm before generating new owner credentials
            </p>
          </div>
        </div>

        <div className="pt-[20px] w-full">
          <div className="bg-[#fff8e9] rounded-[12px] p-[16px] flex items-start gap-[12px] w-full">
            <div className="bg-[#f5e5bc] rounded-full size-[36px] shrink-0 flex items-center justify-center">
              <img
                src={superadminAssets.warningTriangle}
                alt=""
                className="size-[19px] block"
              />
            </div>
            <div className="flex flex-col items-start min-w-0">
              <p className="text-[#76591e] text-[14px] font-bold leading-[20px]">
                This will invalidate the current password
              </p>
              <p className="pt-[4px] text-[#8a7449] text-[12px] font-normal leading-[16px]">
                The clinic owner will be signed out and must use the new credentials to regain access.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-[16px] w-full">
          <div className="border-[0.667px] border-[#dfeae8] rounded-[12px] p-[16px] flex flex-col items-start w-full">
            <span className="text-[#7d9290] text-[12px] font-medium leading-[16px] uppercase">
              Credential recipient
            </span>
            <p className="pt-[8px] text-[#345954] text-[14px] font-bold leading-[20px]">
              {clinic.owner_name || 'Clinic Owner'}
            </p>
            <p className="pt-[4px] text-[#7d9290] text-[12px] font-normal leading-[16px]">
              {clinic.owner_email || clinic.email || 'No email on file'}
            </p>
            <p className="pt-[8px] text-[#b5c5b9] text-[10px] font-normal leading-[15px]">
              {clinic.clinic_name}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-[8px] pt-[24px] w-full">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="bg-white border-[0.667px] border-[#d6e6e4] rounded-[10px] h-[40px] px-[15px] text-[#3f6562] text-[14px] font-bold leading-[20px] cursor-pointer hover:bg-[#f6faf9] transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(clinic)}
            disabled={isSubmitting}
            className="bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border-[0.667px] border-[#218f8a] rounded-[10px] h-[40px] px-[15px] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_rgba(36,140,135,0.18)] cursor-pointer hover:brightness-110 transition-all disabled:opacity-60"
          >
            {isSubmitting ? 'Sending...' : 'Send new credentials'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ResetAccessSentModal({ result, onClose }) {
  const [copiedKey, setCopiedKey] = useState('');

  if (!result) return null;

  const handleCopy = async (key, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const rows = [
    { key: 'email', label: 'Login email', value: result.ownerEmail },
    {
      key: 'reset',
      label: result.temporaryPassword ? 'Temporary password' : 'Activation & reset link',
      value: result.temporaryPassword || result.resetUrl,
    },
    { key: 'portal', label: 'Portal link', value: result.portalLink },
  ].filter((r) => Boolean(r.value));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="credentials-sent-title"
    >
      <div className="bg-white rounded-[16px] p-[24px] w-full max-w-[576px] shadow-[0px_25px_25px_rgba(0,0,0,0.25)] flex flex-col">
        <div className="flex items-start justify-between w-full">
          <div className="flex flex-col items-start">
            <h2
              id="credentials-sent-title"
              className="text-[#104645] text-[18px] font-semibold leading-[28px]"
            >
              New credentials sent
            </h2>
            <p className="pt-[4px] text-[#819591] text-[12px] font-normal leading-[16px]">
              Owner access was reset for {result.clinicName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-[6px] rounded-[8px] hover:bg-[#f2f7f6] cursor-pointer transition-colors"
          >
            <img src={superadminAssets.modalClose} alt="" className="size-[20px] block" />
          </button>
        </div>

        <div className="pt-[20px] flex flex-col items-center w-full">
          <div className="bg-[#e2f6ee] rounded-full size-[56px] flex items-center justify-center">
            <img src={superadminAssets.modalCheck} alt="" className="size-[28px] block" />
          </div>

          <h3 className="pt-[16px] text-[#294d48] text-[18px] font-semibold leading-[28px] text-center">
            Credentials delivered
          </h3>
          <p className="pt-[8px] text-[#718985] text-[12px] font-normal leading-[19.5px] text-center max-w-[384px]">
            {result.emailSent
              ? 'New sign-in credentials and a secure activation link were sent to '
              : 'Reset credentials were generated for '}
            <span className="font-bold text-[#426762]">{result.ownerEmail}</span>.
          </p>

          <div className="pt-[16px] w-full">
            <div className="bg-white border-[0.667px] border-[#dce8e6] rounded-[12px] overflow-hidden w-full">
              {rows.map((row, idx) => (
                <div
                  key={row.key}
                  className={`flex items-center justify-between gap-[12px] px-[12px] py-[10px] ${
                    idx < rows.length - 1 ? 'border-b-[0.667px] border-[#e8efee]' : ''
                  }`}
                >
                  <div className="flex flex-col items-start min-w-0 flex-1">
                    <span className="text-[#91a3a0] text-[12px] font-normal leading-[16px]">
                      {row.label}
                    </span>
                    <span className="pt-[4px] text-[#365b56] text-[14px] font-semibold leading-[20px] truncate w-full">
                      {row.value}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(row.key, row.value)}
                    className="border border-[#d8e6e3] rounded-[6px] px-[10px] py-[6px] text-[#267e76] text-[11px] font-bold leading-[14px] shrink-0 cursor-pointer hover:bg-[#f2f7f6] transition-colors"
                  >
                    {copiedKey === row.key ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-[16px] w-full">
            <div className="bg-[#eef7f5] rounded-[12px] p-[12px] w-full">
              <p className="text-[#587570] text-[12px] font-normal leading-[16px]">
                The owner’s previous sessions have been revoked. This secure reset link expires shortly and requires setting a new password upon sign-in.
              </p>
            </div>
          </div>

          <div className="pt-[20px] w-full">
            <button
              type="button"
              onClick={onClose}
              className="w-full h-[40px] rounded-[10px] bg-gradient-to-b from-[#083f47] via-[#0b4d53] via-[58%] to-[#0a3941] border-[0.667px] border-[#218f8a] shadow-[0px_6px_8px_rgba(36,140,135,0.18)] text-white text-[14px] font-bold leading-[20px] cursor-pointer hover:brightness-110 transition-all"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
