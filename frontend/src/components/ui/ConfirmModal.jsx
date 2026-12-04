import { motion, AnimatePresence } from 'framer-motion';
import { Warning, Trash, Question, Check, SignOut } from '@phosphor-icons/react';

export default function ConfirmModal({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  onConfirm,
  onCancel,
  type = 'warning', // 'danger' | 'warning' | 'info' | 'success' | 'logout'
}) {
  if (!isOpen) return null;

  const isLogout = type === 'logout' || title?.toLowerCase().includes('log out');

  const getTypeStyles = () => {
    if (isLogout) {
      return {
        eyebrow: 'SESSION',
        eyebrowColor: 'text-[#1a8a7a]',
        iconBox: 'bg-[#eef8f7] border-[#cde2df] text-[#1a8a7a]',
        Icon: SignOut,
        isDanger: false,
      };
    }

    switch (type) {
      case 'danger':
        return {
          eyebrow: 'CONFIRM ACTION',
          eyebrowColor: 'text-[#bd534d]',
          iconBox: 'bg-[#fff7f6] border-[#f1d0cd] text-[#bd534d]',
          Icon: Trash,
          isDanger: true,
        };
      case 'success':
        return {
          eyebrow: 'CONFIRMATION',
          eyebrowColor: 'text-[#1a8a7a]',
          iconBox: 'bg-[#eef8f7] border-[#cde2df] text-[#1a8a7a]',
          Icon: Check,
          isDanger: false,
        };
      case 'info':
        return {
          eyebrow: 'CONFIRMATION',
          eyebrowColor: 'text-[#1a8a7a]',
          iconBox: 'bg-[#eef8f7] border-[#cde2df] text-[#1a8a7a]',
          Icon: Question,
          isDanger: false,
        };
      case 'warning':
      default:
        return {
          eyebrow: 'CONFIRMATION',
          eyebrowColor: 'text-[#a0741e]',
          iconBox: 'bg-[#fff9ea] border-[#fde199] text-[#a0741e]',
          Icon: Warning,
          isDanger: false,
        };
    }
  };

  const { eyebrow, eyebrowColor, iconBox, Icon, isDanger } = getTypeStyles();
  const displayMessage =
    message || (isLogout ? 'You will be signed out of your current Pivodent session.' : '');

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center p-4"
        style={{ fontFamily: "'DM Sans', sans-serif" }}
      >
        {/* Backdrop overlay matching Pivodent Dashboard Modals */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onCancel}
          className="absolute inset-0 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)]"
        />

        {/* Modal panel */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.18 }}
          className="relative w-full max-w-[440px] bg-white border border-[#dfeae8] rounded-[14px] p-[28px] shadow-[0px_22px_60px_0px_rgba(23,61,57,0.25)] flex flex-col z-10"
        >
          {/* Close Button */}
          <button
            type="button"
            onClick={onCancel}
            className="absolute right-[18px] top-[14px] text-[#839896] hover:text-[#102f2e] text-[28px] leading-[28px] cursor-pointer"
            aria-label="Close"
          >
            ×
          </button>

          {/* Header */}
          <div className="flex items-center gap-[14px] pr-6">
            <div className={`size-[42px] rounded-[10px] border flex items-center justify-center shrink-0 ${iconBox}`}>
              <Icon size={20} weight="bold" />
            </div>
            <div className="flex flex-col">
              <span className={`text-[9px] font-bold tracking-[1.17px] uppercase leading-[13.5px] ${eyebrowColor}`}>
                {eyebrow}
              </span>
              <h3 className="text-[#102f2e] text-[18px] font-semibold leading-[26px] pt-[2px]">
                {title || (isLogout ? 'Sign out of Pivodent?' : 'Are you sure?')}
              </h3>
            </div>
          </div>

          {/* Message Body */}
          {displayMessage && (
            <div className="mt-[16px] bg-[#f2f8f7] border border-[#dfeae8] rounded-[10px] p-[12px] text-[#315451] text-[12px] leading-[18px]">
              {displayMessage}
            </div>
          )}

          {/* Footer Actions */}
          <div className="border-t border-[#e9f0ef] pt-[17px] mt-[20px] flex items-center justify-end gap-[8px]">
            <button
              type="button"
              onClick={onCancel}
              className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[15px] text-[#3f6562] text-[14px] font-bold leading-[20px] hover:bg-[#f7faf9] transition-colors cursor-pointer"
            >
              {cancelText || (isLogout ? 'No' : 'Cancel')}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`rounded-[10px] h-[40px] px-[16px] text-white text-[14px] font-bold leading-[20px] transition-all cursor-pointer ${
                isDanger
                  ? 'bg-[#bd534d] hover:bg-[#a6443e] border border-[#a6443e] shadow-[0px_6px_8px_0px_rgba(189,83,77,0.18)]'
                  : 'border border-[#218f8a] shadow-[0px_6px_8px_0px_rgba(36,140,135,0.18)] hover:opacity-95'
              }`}
              style={
                !isDanger
                  ? {
                      backgroundImage: 'linear-gradient(165.56deg, rgb(22, 133, 128) 0%, rgb(85, 198, 194) 100%)',
                    }
                  : undefined
              }
            >
              {confirmText || (isLogout ? 'Yes' : 'Confirm')}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
