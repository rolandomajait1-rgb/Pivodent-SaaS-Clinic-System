import { useState } from 'react';
import { useNotifications } from '../../../../context/NotificationContext';
import { testEmailWorkflow, testEmailChatbot } from '../../../../api';
import { API_ROOT } from '../../../../api/client';
import assets from '../../../../assets';

const EmailIntegration = ({
  clinicData,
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

  const [testEmailAddress, setTestEmailAddress] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  // Inbound Email Booking Auto-Responder setup & simulator state
  const [showAutoResponderSetup, setShowAutoResponderSetup] = useState(false);
  const [simEmail, setSimEmail] = useState('');
  const [simMessage, setSimMessage] = useState('Hi! I want to book a dental appointment.');
  const [simulatingBot, setSimulatingBot] = useState(false);
  const [simResult, setSimResult] = useState(null);

  const clinicSlug = clinicData?.slug || clinicData?.id || 'your-clinic';
  const webhookSecret = clinicData?.notification_settings?.email_webhook_secret || '';
  const apiBaseOrigin =
    API_ROOT && API_ROOT.startsWith('http')
      ? API_ROOT
      : typeof window !== 'undefined'
        ? `${window.location.origin}${API_ROOT || '/api'}`
        : 'https://pivodent-api.onrender.com/api';
  const inboundWebhookUrl = `${apiBaseOrigin.replace(/\/+$/, '')}/webhook/email/${clinicSlug}`;

  const gmailAppsScript = `function forwardClinicEmailsToPivodent() {
  var WEBHOOK_URL = "${inboundWebhookUrl}";
  var WEBHOOK_SECRET = "${webhookSecret || 'YOUR_WEBHOOK_SECRET'}";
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
      showToast(`${label} copied to clipboard!`, 'success');
    } catch {
      showToast(`Unable to copy ${label}. Please select and copy manually.`, 'warning');
    }
  };

  const handleSimulateEmailChatbot = async (e) => {
    e?.preventDefault();
    const targetEmail = simEmail.trim();
    const targetMsg = simMessage.trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      showToast('Please enter a valid patient email address to receive the auto-reply.', 'warning');
      return;
    }
    if (!targetMsg) {
      showToast('Please enter a sample patient email message.', 'warning');
      return;
    }

    setSimulatingBot(true);
    setSimResult(null);
    try {
      const res = await testEmailChatbot({
        email: targetEmail,
        subject: 'Dental Appointment Inquiry',
        message: targetMsg,
      });
      setSimResult(res);
      showToast(res.message || 'Email auto-reply triggered!', res.success ? 'success' : 'warning');
    } catch (err) {
      showToast(err.message || 'Failed to test email auto-responder.', 'error');
    } finally {
      setSimulatingBot(false);
    }
  };

  const clinicDisplayName = emailFromName || clinicData?.clinic_name || 'pivodent';
  const replyEmailDisplay = emailReplyTo || clinicData?.email || 'Not configured';
  const isReplyToInvalid =
    Boolean(emailReplyTo && emailReplyTo.trim()) &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailReplyTo.trim());

  const handleSendTestEmail = async (e) => {
    e?.preventDefault();
    const trimmedTest = testEmailAddress.trim();
    if (!trimmedTest) {
      showToast('Please enter an email address to receive the test email.', 'warning');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedTest)) {
      showToast('Please enter a valid test email address.', 'warning');
      return;
    }

    setSendingTestEmail(true);
    try {
      await testEmailWorkflow(
        testEmailAddress.trim(),
        emailSubjectApproved || `Confirmed: Appointment at ${clinicDisplayName}`,
        emailBodyApproved || `<p>Dear Patient, your appointment at ${clinicDisplayName} has been confirmed.</p>`
      );
      showToast('Test email sent successfully! Please check your inbox.', 'success');
    } catch (err) {
      showToast('Failed to send test email: ' + (err.message || 'Please check email settings'), 'error');
    } finally {
      setSendingTestEmail(false);
    }
  };

  return (
    <div
      className="w-full p-5 rounded-2xl shadow-[0px_1px_2px_0px_rgba(15,41,64,0.04)] outline-1 -outline-offset-1 outline-[#DFE7F1] flex flex-col justify-start items-start overflow-hidden font-['Work_Sans',sans-serif]"
      style={{
        background: 'linear-gradient(90deg, rgba(255, 255, 255, 0.43) 0%, rgba(213, 226, 236, 0.29) 25%, rgba(255, 13, 0, 0.13) 50%, rgba(248, 223, 78, 0.12) 75%, rgba(118, 217, 168, 0.16) 100%), #FFFFFF',
      }}
    >
      {/* Top Header matching Figma 1:1 */}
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
                <div className="text-yellow-600 text-[11px] font-medium font-['Work_Sans']">Auto Relay</div>
              </div>
            </div>
            <div className="text-[#64748B] text-xs font-normal font-['Work_Sans'] leading-4">
              Automated confirmations and reminders with your clinic branding.
            </div>
          </div>
        </div>
        <div className="px-2.5 py-0.5 bg-green-500 rounded-[30px] flex justify-center items-center gap-2">
          <div className="text-green-100 text-xs font-medium font-['Work_Sans'] leading-4">Active</div>
        </div>
      </div>

      <div className="self-stretch h-px bg-[#DFE7F1]/60" />

      {/* Main Two-Column Row matching Figma 1:1 */}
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
                    placeholder="pivodent"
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
                    placeholder="e.g. info@pivodent.com"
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

            {/* Checkbox Card 1 */}
            <div
              onClick={() => setEmailConfirmationEnabled && setEmailConfirmationEnabled(!emailConfirmationEnabled)}
              className="self-stretch px-3 py-1.5 bg-slate-50 rounded-lg outline-1 -outline-offset-1 outline-[#DFE7F1] flex items-center gap-2.5 cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
            >
              <div className="size-4 bg-[#002C39] rounded-sm flex justify-center items-center shrink-0">
                <div className="text-white text-xs font-bold font-['Work_Sans']">
                  {emailConfirmationEnabled ? '✓' : ''}
                </div>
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

            {/* Checkbox Card 2 */}
            <div
              onClick={() => setEmailReminderEnabled && setEmailReminderEnabled(!emailReminderEnabled)}
              className="self-stretch px-3 py-1.5 bg-slate-50 rounded-lg outline-1 -outline-offset-1 outline-[#DFE7F1] flex items-center gap-2.5 cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
            >
              <div className="size-4 bg-[#002C39] rounded-sm flex justify-center items-center shrink-0">
                <div className="text-white text-xs font-bold font-['Work_Sans']">
                  {emailReminderEnabled ? '✓' : ''}
                </div>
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

            {/* Checkbox Card 3: Inbound Email Booking Auto-Responder */}
            <div
              onClick={() => setEmailAutoReplyEnabled && setEmailAutoReplyEnabled(!emailAutoReplyEnabled)}
              className="self-stretch px-3 py-1.5 bg-slate-50 rounded-lg outline-1 -outline-offset-1 outline-[#DFE7F1] flex items-center gap-2.5 cursor-pointer hover:bg-slate-100/70 transition-colors select-none"
            >
              <div className="size-4 bg-[#002C39] rounded-sm flex justify-center items-center shrink-0">
                <div className="text-white text-xs font-bold font-['Work_Sans']">
                  {emailAutoReplyEnabled ? '✓' : ''}
                </div>
              </div>
              <div className="flex-1 flex flex-col justify-start items-start">
                <div className="text-teal-950 text-xs font-semibold font-['Work_Sans']">
                  Email Booking Auto-Responder (Chatbot)
                </div>
                <div className="text-[#64748B] text-[10.5px] font-normal font-['Work_Sans']">
                  Automatically replies with your Booking Portal link when a patient emails to book.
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
                  Send confirmations and visit reminders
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

        {/* Right: Email Preview Box matching Figma 1:1 */}
        <div className="w-full lg:w-133.5 bg-white rounded-xl outline-1 -outline-offset-1 outline-[#DFE7F1] overflow-hidden flex flex-col justify-between shrink-0">
          
          {/* Header */}
          <div className="w-full h-11 px-3.5 py-2.5 bg-slate-50 border-b border-[#DFE7F1] flex justify-between items-center shrink-0">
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
            <div className="px-2.5 py-0.5 bg-green-500 rounded-[30px] flex justify-center items-center gap-1.5">
              <div className="text-green-100 text-[11px] font-medium font-['Work_Sans'] leading-none">Active</div>
            </div>
          </div>

          {/* Canvas Content */}
          <div className="w-full px-3.5 py-2 flex flex-col justify-between flex-1 text-xs overflow-hidden">
            <div className="self-stretch flex flex-col justify-start items-start gap-2">
              <div className="self-stretch justify-start">
                <span className="text-teal-950 text-xs font-semibold font-['Work_Sans']">From:</span>
                <span className="text-[#64748B] text-xs font-normal font-['Work_Sans']"> {clinicDisplayName}</span>
              </div>
              <div className="self-stretch justify-start">
                <span className="text-teal-950 text-xs font-semibold font-['Work_Sans']">Reply-To:</span>
                <span className="text-[#64748B] text-xs font-normal font-['Work_Sans']"> {replyEmailDisplay}</span>
              </div>
              <div className="self-stretch justify-start">
                <span className="text-teal-950 text-xs font-semibold font-['Work_Sans']">Subject:</span>
                <span className="text-[#64748B] text-xs font-normal font-['Work_Sans']"> Confirmed: Appointment at {clinicDisplayName}</span>
              </div>
            </div>

            <div className="self-stretch h-px bg-[#DFE7F1]" />

            {/* Centered Logo matching Figma */}
            <div className="self-stretch flex flex-col justify-start items-center gap-2 py-0.5">
              <div className="size-8 bg-slate-50 rounded-md outline-1 -outline-offset-1 outline-[#DFE7F1] flex justify-center items-center overflow-hidden">
                <img
                  src={assets.dashboardLogo || assets.pivodentLogo}
                  alt={clinicDisplayName}
                  className="size-5 object-contain"
                />
              </div>
              <div className="text-teal-950 text-[10.5px] font-medium font-['Work_Sans']">
                {clinicDisplayName}
              </div>
            </div>

            {/* Greeting & Message */}
            <div className="self-stretch flex flex-col justify-start items-start gap-2">
              <div className="self-stretch justify-start">
                <span className="text-teal-950 text-xs font-normal font-['Work_Sans']">Dear </span>
                <span className="text-teal-950 text-xs font-bold font-['Work_Sans']">Patient,</span>
              </div>
              <div className="self-stretch justify-start">
                <span className="text-teal-950 text-xs font-normal font-['Work_Sans']">Your appointment has been </span>
                <span className="text-[#002C39] text-xs font-bold font-['Work_Sans']">confirmed!</span>
              </div>
            </div>

            <div className="self-stretch h-px bg-[#DFE7F1]" />

            {/* Summary Row */}
            <div className="self-stretch flex justify-between items-start">
              <div className="text-[#64748B] text-xs font-normal font-['Work_Sans']">Service</div>
              <div className="text-teal-950 text-xs font-semibold font-['Work_Sans']">Tooth Cleaning</div>
            </div>
          </div>

          {/* Test Dispatcher Input Bar matching Figma 1:1 */}
          <form
            onSubmit={handleSendTestEmail}
            className="w-full h-11 bg-slate-50 border-t border-[#DFE7F1] px-2.5 flex items-center justify-between gap-2 shrink-0"
          >
            <div className="flex-1 h-7.5 px-2.5 bg-white rounded-lg outline-1 -outline-offset-1 outline-[#DFE7F1] flex items-center">
              <input
                type="email"
                value={testEmailAddress}
                onChange={(e) => setTestEmailAddress(e.target.value)}
                placeholder="Enter email to test..."
                className="w-full text-slate-700 placeholder-slate-400 text-xs font-normal font-['Work_Sans'] bg-transparent outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!testEmailAddress.trim() || sendingTestEmail}
              className="px-3 py-1.5 bg-[#002C39] hover:bg-[#003b4c] rounded-lg flex justify-center items-center gap-1.5 cursor-pointer transition-colors shadow-xs shrink-0 disabled:opacity-40"
            >
              <div className="size-3.5 relative overflow-hidden shrink-0">
                <div className="size-3 left-[1.17px] top-[1.17px] absolute outline-1 outline-offset-[-0.50px] outline-white" />
                <div className="w-1.5 h-1 left-[5.25px] top-[2.33px] absolute outline-1 outline-offset-[-0.50px] outline-white" />
              </div>
              <span className="text-white text-xs font-bold font-['Work_Sans'] leading-4">
                {sendingTestEmail ? 'Sending...' : 'Send Test'}
              </span>
            </button>
          </form>

        </div>

      </div>

      {/* Inbound Email Chatbot Setup & Live Simulator Drawer */}
      <div className="w-full mt-3.5 bg-white rounded-xl outline-1 -outline-offset-1 outline-[#DFE7F1] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAutoResponderSetup((prev) => !prev)}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-slate-50/70 hover:bg-slate-50 transition-colors cursor-pointer text-left"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-bold uppercase shrink-0">
              EMAIL BOT
            </span>
            <div className="min-w-0">
              <div className="text-teal-950 text-xs font-semibold truncate">
                Inbound Email Auto-Responder Setup &amp; Live Test
              </div>
              <div className="text-[#64748B] text-[10.5px] truncate">
                Connect your clinic Gmail (free 1-min Apps Script) or test booking auto-replies right here.
              </div>
            </div>
          </div>
          <span className="text-teal-800 text-xs font-bold shrink-0">
            {showAutoResponderSetup ? 'Hide ▲' : 'Configure & Test ▼'}
          </span>
        </button>

        {showAutoResponderSetup && (
          <div className="p-4 border-t border-[#DFE7F1] grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Webhook & Ready-to-Copy Gmail Bridge Script */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div>
                <div className="text-slate-700 text-[11px] font-bold uppercase mb-1">
                  1. Clinic Inbound Webhook URL
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inboundWebhookUrl}
                    className="flex-1 h-8.5 px-2.5 bg-slate-50 border border-[#DFE7F1] rounded-lg text-[11px] font-mono text-slate-700 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => copyToClipboard(inboundWebhookUrl, 'Webhook URL')}
                    className="px-3 h-8.5 rounded-lg bg-[#002C39] hover:bg-[#003b4c] text-white text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    Copy
                  </button>
                </div>
              </div>

              <div>
                <div className="text-slate-700 text-[11px] font-bold uppercase mb-1">
                  2. Webhook Secret Header (<code className="font-mono text-[10px]">X-Email-Webhook-Secret</code>)
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={webhookSecret || 'Save or reload settings to generate secret'}
                    className="flex-1 h-8.5 px-2.5 bg-slate-50 border border-[#DFE7F1] rounded-lg text-[11px] font-mono text-slate-700 outline-none"
                  />
                  {webhookSecret && (
                    <button
                      type="button"
                      onClick={() => copyToClipboard(webhookSecret, 'Webhook Secret')}
                      className="px-3 h-8.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-[#DFE7F1] text-slate-700 text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Copy
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-700 text-[11px] font-bold uppercase">
                    3. Free Gmail Auto-Forwarder (Google Apps Script)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(gmailAppsScript, 'Gmail Apps Script')}
                    className="text-teal-700 hover:underline text-[11px] font-bold cursor-pointer"
                  >
                    Copy Script
                  </button>
                </div>
                <pre className="p-2.5 rounded-lg bg-slate-900 text-teal-100 text-[10px] font-mono overflow-x-auto max-h-40 leading-relaxed">
                  {gmailAppsScript}
                </pre>
                <p className="text-[10.5px] text-[#64748B] mt-1.5 leading-snug">
                  Paste at <strong className="text-slate-700">script.google.com</strong> (logged into your clinic Gmail) → click Triggers → Add Trigger → <strong className="text-slate-700">Time-driven · Every minute</strong>. Every new patient email will instantly receive your Booking Portal link!
                </p>
              </div>
            </div>

            {/* Right: Live Auto-Responder Simulator */}
            <div className="lg:col-span-5 bg-slate-50/80 border border-[#DFE7F1] rounded-xl p-3.5 flex flex-col justify-between gap-3">
              <div>
                <div className="text-teal-950 text-xs font-bold mb-0.5">
                  Test Email Booking Auto-Reply
                </div>
                <p className="text-[11px] text-[#64748B] mb-3 leading-snug">
                  Simulate a patient emailing your clinic. Pivodent will detect the intent, reply with your Booking Portal link, and log the thread in <strong>Messenger Inbox → Email</strong>.
                </p>

                <form onSubmit={handleSimulateEmailChatbot} className="space-y-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-600 uppercase mb-1">
                      Patient Email (Receives Auto-Reply)
                    </label>
                    <input
                      type="email"
                      required
                      value={simEmail}
                      onChange={(e) => setSimEmail(e.target.value)}
                      placeholder="patient@gmail.com"
                      className="w-full h-8.5 px-2.5 bg-white border border-[#DFE7F1] rounded-lg text-xs text-slate-700 outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-600 uppercase mb-1">
                      Sample Patient Email Message
                    </label>
                    <textarea
                      rows="3"
                      required
                      value={simMessage}
                      onChange={(e) => setSimMessage(e.target.value)}
                      placeholder="Hi, I want to book an appointment for teeth cleaning."
                      className="w-full p-2.5 bg-white border border-[#DFE7F1] rounded-lg text-xs text-slate-700 outline-none focus:border-teal-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={simulatingBot}
                    className="w-full h-9 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {simulatingBot ? 'Sending Auto-Reply...' : 'Simulate Incoming Email & Auto-Reply'}
                  </button>
                </form>
              </div>

              {simResult && (
                <div className="p-2.5 rounded-lg bg-white border border-teal-200 text-[11px] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-teal-900">Detected Intent:</span>
                    <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-mono text-[10px] font-bold">
                      {simResult.intent}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-snug">{simResult.preview}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

    </div>
  );
};

export default EmailIntegration;
