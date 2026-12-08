import { useState } from 'react';
import {
  Check,
  Copy,
  PaperPlaneTilt,
  X,
} from '@phosphor-icons/react';
import { useNotifications } from '../../../../context/NotificationContext';
import { testEmailWorkflow, testEmailChatbot } from '../../../../api';
import { API_ROOT } from '../../../../api/client';
import assets from '../../../../assets';

const EmailIntegration = ({
  clinicData,
  clinicLogo,
  emailEnabled = true,
  setEmailEnabled,
  emailFromName = 'pivodent',
  setEmailFromName,
  emailReplyTo = '',
  setEmailReplyTo,
  emailConfirmationEnabled = true,
  setEmailConfirmationEnabled,
  emailReminderEnabled = true,
  setEmailReminderEnabled,
  emailAutoReplyEnabled = true,
  setEmailAutoReplyEnabled,
  emailSubjectApproved,
  emailBodyApproved,
}) => {
  const { showToast } = useNotifications();

  // Right-side preview mode: 'confirmation' | 'auto-reply'
  const [previewTab, setPreviewTab] = useState('confirmation');
  const [testEmailAddress, setTestEmailAddress] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  // Optional plain-English Gmail link helper modal (kept out of sight unless requested)
  const [showGmailHelper, setShowGmailHelper] = useState(false);

  const clinicSlug = clinicData?.slug || clinicData?.id || 'your-clinic';
  const webhookSecret = clinicData?.notification_settings?.email_webhook_secret || '';
  const apiBaseOrigin =
    API_ROOT && API_ROOT.startsWith('http')
      ? API_ROOT
      : typeof window !== 'undefined'
        ? `${window.location.origin}${API_ROOT || '/api'}`
        : 'https://pivodent-saas-clinic-system.onrender.com/api';
  const inboundEndpoint = `${apiBaseOrigin.replace(/\/+$/, '')}/webhook/email/${clinicSlug}`;

  const gmailHelperCode = `function forwardClinicEmailsToPivodent() {
  var WEBHOOK_URL = "${inboundEndpoint}";
  var WEBHOOK_SECRET = "${webhookSecret || 'YOUR_CLINIC_KEY'}";
  var threads = GmailApp.search('is:unread in:inbox newer_than:1d -label:pivodent-replied', 0, 10);
  var label = GmailApp.getUserLabelByName('pivodent-replied') || GmailApp.createLabel('pivodent-replied');

  threads.forEach(function(thread) {
    var messages = thread.getMessages();
    var msg = messages[messages.length - 1];
    if (!msg || !msg.isUnread()) return;

    var payload = {
      from_email: msg.getFrom(),
      subject: msg.getSubject(),
      body: msg.getPlainBody(),
      message_id: msg.getId()
    };

    var res = UrlFetchApp.fetch(WEBHOOK_URL, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'X-Email-Webhook-Secret': WEBHOOK_SECRET },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    if (res.getResponseCode() === 200) {
      thread.addLabel(label);
      msg.markRead();
    }
  });
}`;

  const copyToClipboard = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied!`, 'success');
    } catch {
      showToast(`Unable to copy ${label}. Please try again.`, 'warning');
    }
  };

  const clinicDisplayName = emailFromName || clinicData?.clinic_name || 'Pivodent';
  const replyEmailDisplay = emailReplyTo || clinicData?.email || 'Not set yet';
  const isReplyToInvalid =
    Boolean(emailReplyTo && emailReplyTo.trim()) &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailReplyTo.trim());

  const handleSendTest = async (e) => {
    e?.preventDefault();
    const trimmedEmail = testEmailAddress.trim();
    if (!trimmedEmail) {
      showToast('Please enter an email address first.', 'warning');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      showToast('Please enter a valid email address.', 'warning');
      return;
    }

    setSendingTestEmail(true);
    try {
      if (previewTab === 'auto-reply') {
        const res = await testEmailChatbot({
          email: trimmedEmail,
          subject: 'Dental Appointment Inquiry',
          message: 'Hi! I would like to book a dental appointment.',
        });
        showToast(
          res.success
            ? 'Sample auto-reply sent! Please check your inbox.'
            : (res.message || 'Auto-reply preview triggered.'),
          res.success ? 'success' : 'warning'
        );
      } else {
        await testEmailWorkflow(
          trimmedEmail,
          emailSubjectApproved || `Confirmed: Appointment at ${clinicDisplayName}`,
          emailBodyApproved || `<p>Dear Patient, your appointment at ${clinicDisplayName} has been confirmed.</p>`
        );
        showToast('Test confirmation email sent! Please check your inbox.', 'success');
      }
    } catch (err) {
      showToast(err.message || 'Unable to send test email. Please check your email settings.', 'error');
    } finally {
      setSendingTestEmail(false);
    }
  };

  const previewIsActive = previewTab === 'auto-reply'
    ? (emailEnabled && emailAutoReplyEnabled)
    : emailEnabled;

  return (
    <div
      className="w-full p-5 rounded-2xl shadow-[0px_1px_2px_0px_rgba(15,41,64,0.04)] outline-1 -outline-offset-1 outline-[#DFE7F1] flex flex-col justify-start items-start overflow-hidden font-['Work_Sans',sans-serif]"
      style={{
        background: 'linear-gradient(90deg, rgba(255, 255, 255, 0.43) 0%, rgba(213, 226, 236, 0.29) 25%, rgba(255, 13, 0, 0.13) 50%, rgba(248, 223, 78, 0.12) 75%, rgba(118, 217, 168, 0.16) 100%), #FFFFFF',
      }}
    >
      {/* Top Header */}
      <div className="self-stretch pb-3 flex justify-between items-center">
        <div className="flex justify-start items-center gap-2.5">
          <div className="size-8 rounded-lg flex justify-center items-center">
            <img
              src={assets.footerGmail}
              alt="Email"
              className="size-7 object-contain"
            />
          </div>
          <div className="inline-flex flex-col justify-start items-start gap-0.5">
            <div className="inline-flex justify-start items-center gap-2">
              <div className="text-teal-950 text-sm md:text-base font-semibold font-['Work_Sans'] leading-5">
                Email Notifications
              </div>
              <div className="px-2 py-0.5 bg-yellow-100 rounded-[10px] flex justify-center items-center">
                <div className="text-yellow-700 text-[11px] font-medium font-['Work_Sans']">Automated</div>
              </div>
            </div>
            <div className="text-[#64748B] text-xs font-normal font-['Work_Sans'] leading-4">
              Automated confirmations, reminders, and instant replies with your clinic branding.
            </div>
          </div>
        </div>
        <div
          className={`px-2.5 py-0.5 rounded-[30px] flex justify-center items-center gap-2 ${
            emailEnabled ? 'bg-green-500' : 'bg-slate-200'
          }`}
        >
          <div
            className={`text-xs font-medium font-['Work_Sans'] leading-4 ${
              emailEnabled ? 'text-green-50' : 'text-slate-600'
            }`}
          >
            {emailEnabled ? 'Active' : 'Paused'}
          </div>
        </div>
      </div>

      <div className="self-stretch h-px bg-[#DFE7F1]/60" />

      {/* Main Two-Column Row */}
      <div className="w-full pt-3.5 flex flex-col lg:flex-row justify-start items-stretch gap-4">

        {/* Left: Sender Information & Automated Patient Emails */}
        <div className="flex-1 w-full min-w-0 bg-white rounded-xl outline-1 -outline-offset-1 outline-[#DFE7F1] overflow-hidden flex flex-col justify-between p-4 gap-4">
          <div className="self-stretch flex flex-col justify-start items-start gap-2 mb-1">
            <div className="text-slate-700 text-xs font-bold font-['Work_Sans'] uppercase leading-4">
              Sender Information
            </div>
            <div className="self-stretch flex flex-col sm:flex-row justify-start items-start gap-3">
              <div className="flex-1 w-full flex flex-col justify-start items-start gap-2">
                <div className="text-slate-700 text-xs font-medium font-['Work_Sans'] leading-4">
                  Clinic Display Name
                </div>
                <div className="self-stretch h-8.5 px-3 bg-white rounded-lg shadow-[0px_1px_2px_0px_rgba(15,41,64,0.04)] outline-1 -outline-offset-1 outline-[#DFE7F1] flex items-center overflow-hidden">
                  <input
                    type="text"
                    value={emailFromName}
                    onChange={(e) => setEmailFromName && setEmailFromName(e.target.value)}
                    placeholder="Your Dental Clinic"
                    className="flex-1 text-teal-950 text-xs font-normal font-['Work_Sans'] leading-5 bg-transparent outline-none"
                  />
                </div>
                <div className="text-[#64748B] text-[10.5px] font-normal font-['Work_Sans']">
                  Sender name shown to patients.
                </div>
              </div>

              <div className="flex-1 w-full flex flex-col justify-start items-start gap-2">
                <div className="text-slate-700 text-xs font-medium font-['Work_Sans'] leading-4">
                  Clinic Reply-To Email
                </div>
                <div className={`self-stretch h-8.5 px-3 bg-white rounded-lg shadow-[0px_1px_2px_0px_rgba(15,41,64,0.04)] outline-1 -outline-offset-1 flex items-center overflow-hidden ${isReplyToInvalid ? 'outline-rose-400' : 'outline-[#DFE7F1]'}`}>
                  <input
                    type="email"
                    maxLength={255}
                    value={emailReplyTo}
                    onChange={(e) => setEmailReplyTo && setEmailReplyTo(e.target.value)}
                    placeholder="e.g. info@yourclinic.com"
                    className="flex-1 text-slate-700 placeholder-slate-400 text-xs font-normal font-['Work_Sans'] leading-5 bg-transparent outline-none"
                  />
                </div>
                {isReplyToInvalid ? (
                  <div className="text-rose-600 text-[10.5px] font-medium font-['Work_Sans']">
                    Please enter a valid reply-to email address.
                  </div>
                ) : (
                  <div className="text-[#64748B] text-[10.5px] font-normal font-['Work_Sans']">
                    Where patient replies are sent.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="self-stretch flex flex-col justify-start items-start gap-1.5">
            <div className="text-slate-700 text-xs font-bold font-['Work_Sans'] uppercase leading-4">
              Automated Patient Emails
            </div>

            {/* Checkbox Card 1: Booking Confirmation */}
            <div
              onClick={() => {
                if (setEmailConfirmationEnabled) setEmailConfirmationEnabled(!emailConfirmationEnabled);
                setPreviewTab('confirmation');
              }}
              className="self-stretch px-3 py-1.5 bg-slate-50 rounded-lg outline-1 -outline-offset-1 outline-[#DFE7F1] flex items-center gap-2.5 cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
            >
              <div className={`size-4 rounded-sm flex justify-center items-center shrink-0 transition-colors ${emailConfirmationEnabled ? 'bg-[#002C39]' : 'bg-white border border-slate-300'}`}>
                {emailConfirmationEnabled && <Check size={11} weight="bold" className="text-white" />}
              </div>
              <div className="flex-1 flex flex-col justify-start items-start">
                <div className="text-teal-950 text-xs font-semibold font-['Work_Sans']">
                  Booking Confirmation
                </div>
                <div className="text-[#64748B] text-[10.5px] font-normal font-['Work_Sans']">
                  Sent automatically once an appointment is approved.
                </div>
              </div>
            </div>

            {/* Checkbox Card 2: 24-Hour Reminder */}
            <div
              onClick={() => setEmailReminderEnabled && setEmailReminderEnabled(!emailReminderEnabled)}
              className="self-stretch px-3 py-1.5 bg-slate-50 rounded-lg outline-1 -outline-offset-1 outline-[#DFE7F1] flex items-center gap-2.5 cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
            >
              <div className={`size-4 rounded-sm flex justify-center items-center shrink-0 transition-colors ${emailReminderEnabled ? 'bg-[#002C39]' : 'bg-white border border-slate-300'}`}>
                {emailReminderEnabled && <Check size={11} weight="bold" className="text-white" />}
              </div>
              <div className="flex-1 flex flex-col justify-start items-start">
                <div className="text-teal-950 text-xs font-semibold font-['Work_Sans']">
                  24-Hour Visit Reminder
                </div>
                <div className="text-[#64748B] text-[10.5px] font-normal font-['Work_Sans']">
                  Sent 1 day before the visit to reduce no-shows.
                </div>
              </div>
            </div>

            {/* Checkbox Card 3: Automatic Email Reply */}
            <div
              onClick={() => {
                if (setEmailAutoReplyEnabled) setEmailAutoReplyEnabled(!emailAutoReplyEnabled);
                setPreviewTab('auto-reply');
              }}
              className="self-stretch px-3 py-1.5 bg-slate-50 rounded-lg outline-1 -outline-offset-1 outline-[#DFE7F1] flex items-center gap-2.5 cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
            >
              <div className={`size-4 rounded-sm flex justify-center items-center shrink-0 transition-colors ${emailAutoReplyEnabled ? 'bg-[#002C39]' : 'bg-white border border-slate-300'}`}>
                {emailAutoReplyEnabled && <Check size={11} weight="bold" className="text-white" />}
              </div>
              <div className="flex-1 flex flex-col justify-start items-start">
                <div className="text-teal-950 text-xs font-semibold font-['Work_Sans']">
                  Automatic Email Reply
                </div>
                <div className="text-[#64748B] text-[10.5px] font-normal font-['Work_Sans']">
                  Replies with your booking link whenever a patient emails to inquire.
                </div>
              </div>
            </div>

            {/* Master Toggle */}
            <div className="self-stretch px-3 py-1.5 bg-white rounded-lg outline-1 -outline-offset-1 outline-[#DFE7F1] flex justify-between items-center">
              <div className="flex flex-col justify-start items-start">
                <div className="text-teal-950 text-xs font-semibold font-['Work_Sans']">
                  Enable Patient Emails
                </div>
                <div className="text-[#64748B] text-[10.5px] font-normal font-['Work_Sans']">
                  Send confirmations, reminders, and automatic replies
                </div>
              </div>
              <div
                onClick={() => setEmailEnabled && setEmailEnabled(!emailEnabled)}
                className={`w-11 px-0.75 py-0.5 rounded-full inline-flex flex-col justify-center transition-colors cursor-pointer shrink-0 overflow-hidden ${
                  emailEnabled ? 'bg-teal-600 items-end' : 'bg-slate-300 items-start'
                }`}
              >
                <div className="size-3.5 relative bg-white rounded-full shadow-[0px_1px_2px_-1px_rgba(0,0,0,0.10)]" />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Unified Patient Email Preview (Confirmation & Auto-Reply) */}
        <div className="w-full lg:w-133.5 bg-white rounded-xl outline-1 -outline-offset-1 outline-[#DFE7F1] overflow-hidden flex flex-col justify-between shrink-0">

          {/* Preview Header with Clean Mode Switcher */}
          <div className="w-full min-h-11 px-3.5 py-2 bg-slate-50 border-b border-[#DFE7F1] flex flex-wrap justify-between items-center gap-2 shrink-0">
            <div className="flex justify-start items-center gap-2">
              <div className="size-5 rounded-sm flex justify-center items-center">
                <img
                  src={assets.footerGmail}
                  alt="Email"
                  className="size-4 object-contain"
                />
              </div>
              <div className="flex flex-col justify-start items-start gap-px">
                <div className="text-teal-950 text-xs font-semibold font-['Work_Sans']">
                  Email Preview
                </div>
                <div className="text-[#64748B] text-[10px] font-normal font-['Work_Sans'] leading-none">
                  Patient View
                </div>
              </div>
            </div>

            {/* Clean 2-tab switcher replacing the technical inbound drawer */}
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 border border-[#DFE7F1]">
                <button
                  type="button"
                  onClick={() => setPreviewTab('confirmation')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                    previewTab === 'confirmation'
                      ? 'bg-white text-teal-950 shadow-2xs'
                      : 'text-slate-600 hover:text-teal-950'
                  }`}
                >
                  Confirmation
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('auto-reply')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                    previewTab === 'auto-reply'
                      ? 'bg-white text-teal-950 shadow-2xs'
                      : 'text-slate-600 hover:text-teal-950'
                  }`}
                >
                  Auto-Reply
                </button>
              </div>

              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold leading-none ${
                  previewIsActive
                    ? 'bg-green-100 text-green-700'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {previewIsActive ? 'On' : 'Off'}
              </span>
            </div>
          </div>

          {/* Canvas Content */}
          <div className="w-full px-4 py-3 flex flex-col justify-between flex-1 text-xs gap-3 overflow-hidden">
            {/* Email Envelope Header */}
            <div className="self-stretch flex flex-col justify-start items-start gap-1.5">
              <div className="self-stretch truncate">
                <span className="text-teal-950 text-xs font-semibold">From:</span>
                <span className="text-[#64748B] text-xs font-normal"> {clinicDisplayName}</span>
              </div>
              <div className="self-stretch truncate">
                <span className="text-teal-950 text-xs font-semibold">Reply-To:</span>
                <span className="text-[#64748B] text-xs font-normal"> {replyEmailDisplay}</span>
              </div>
              <div className="self-stretch truncate">
                <span className="text-teal-950 text-xs font-semibold">Subject:</span>
                <span className="text-[#64748B] text-xs font-normal">
                  {previewTab === 'auto-reply'
                    ? ` Re: Appointment Inquiry — ${clinicDisplayName}`
                    : ` Confirmed: Appointment at ${clinicDisplayName}`}
                </span>
              </div>
            </div>

            <div className="self-stretch h-px bg-[#DFE7F1]" />

            {/* Centered Clinic Identity */}
            <div className="self-stretch flex flex-col justify-start items-center gap-1.5">
              <div className="size-8 bg-slate-50 rounded-md outline-1 -outline-offset-1 outline-[#DFE7F1] flex justify-center items-center overflow-hidden">
                <img
                  src={clinicLogo || assets.dashboardLogo || assets.pivodentLogo}
                  alt={clinicDisplayName}
                  className="size-5 object-contain"
                />
              </div>
              <div className="text-teal-950 text-[11px] font-semibold">
                {clinicDisplayName}
              </div>
            </div>

            {/* Tab-specific Patient Email Body */}
            {previewTab === 'confirmation' ? (
              <>
                <div className="self-stretch flex flex-col justify-start items-start gap-1.5">
                  <div>
                    <span className="text-teal-950 text-xs">Dear </span>
                    <span className="text-teal-950 text-xs font-bold">Patient,</span>
                  </div>
                  <div>
                    <span className="text-teal-950 text-xs">Your appointment has been </span>
                    <span className="text-[#002C39] text-xs font-bold">confirmed!</span>
                  </div>
                </div>

                <div className="self-stretch h-px bg-[#DFE7F1]" />

                <div className="self-stretch flex justify-between items-center">
                  <span className="text-[#64748B] text-xs">Service</span>
                  <span className="text-teal-950 text-xs font-semibold">Teeth Cleaning</span>
                </div>
              </>
            ) : (
              <>
                <div className="self-stretch flex flex-col justify-start items-start gap-2">
                  <p className="text-teal-950 text-xs leading-relaxed">
                    Thank you for messaging <strong>{clinicDisplayName}</strong>. You can check available schedules and reserve a visit online anytime:
                  </p>
                  <div className="w-full py-2 px-3 rounded-lg bg-[#002C39] text-white text-[11.5px] font-semibold text-center">
                    Book an Appointment Online
                  </div>
                </div>

                <div className="self-stretch pt-1.5 border-t border-[#EDF2F7] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#64748B]">
                    Patient inquiries also appear in your Inbox.
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowGmailHelper(true)}
                    className="text-[11px] font-semibold text-teal-800 hover:underline shrink-0 cursor-pointer"
                  >
                    Connect Gmail
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Unified Test Bar */}
          <form
            onSubmit={handleSendTest}
            className="w-full h-11 bg-slate-50 border-t border-[#DFE7F1] px-2.5 flex items-center justify-between gap-2 shrink-0"
          >
            <div className="flex-1 h-7.5 px-2.5 bg-white rounded-lg outline-1 -outline-offset-1 outline-[#DFE7F1] flex items-center">
              <input
                type="email"
                value={testEmailAddress}
                onChange={(e) => setTestEmailAddress(e.target.value)}
                placeholder={
                  previewTab === 'auto-reply'
                    ? 'Enter your email to try auto-reply...'
                    : 'Enter email to send a test...'
                }
                className="w-full text-slate-700 placeholder-slate-400 text-xs font-normal font-['Work_Sans'] bg-transparent outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!testEmailAddress.trim() || sendingTestEmail}
              className="px-3 py-1.5 bg-[#002C39] hover:bg-[#003b4c] rounded-lg flex justify-center items-center gap-1.5 cursor-pointer transition-colors shadow-xs shrink-0 disabled:opacity-40"
            >
              <PaperPlaneTilt size={13} weight="bold" className="text-white shrink-0" />
              <span className="text-white text-xs font-bold font-['Work_Sans'] leading-4">
                {sendingTestEmail
                  ? 'Sending...'
                  : previewTab === 'auto-reply'
                    ? 'Test Reply'
                    : 'Send Test'}
              </span>
            </button>
          </form>

        </div>

      </div>

      {/* Plain-English Gmail Connection Modal (only shown when clicking "Connect Gmail") */}
      {showGmailHelper && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowGmailHelper(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-[#DFE7F1] shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#EDF2F7] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-teal-950">
                  Connect Your Clinic Gmail
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Let Pivodent automatically reply when patients email your clinic.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGmailHelper(false)}
                className="size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Close"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <ol className="space-y-3 text-xs text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="size-5 rounded-full bg-teal-50 text-teal-800 font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Click <strong>Copy Gmail Helper</strong> below to copy your clinic&apos;s ready-made setup snippet.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="size-5 rounded-full bg-teal-50 text-teal-800 font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Open <strong>script.google.com</strong> using your clinic Gmail account, start a new project, and paste it in.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="size-5 rounded-full bg-teal-50 text-teal-800 font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    In the left menu, open <strong>Triggers → Add Trigger</strong> and set it to run <strong>Every minute</strong>.
                  </span>
                </li>
              </ol>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EDF2F7]">
                <button
                  type="button"
                  onClick={() => setShowGmailHelper(false)}
                  className="px-3.5 py-2 rounded-lg border border-[#DFE7F1] text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => copyToClipboard(gmailHelperCode, 'Gmail setup helper')}
                  className="px-4 py-2 rounded-lg bg-[#002C39] hover:bg-[#003b4c] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy size={14} weight="bold" />
                  <span>Copy Gmail Helper</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default EmailIntegration;
