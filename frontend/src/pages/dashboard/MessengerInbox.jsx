import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  getInboxConversations,
  sendInboxReply,
  updateInboxConversationStatus,
  updateAppointmentStatus,
} from '../../api';
import { useNotifications } from '../../context/NotificationContext';
import PatientModal from '../../components/patients/PatientModal';
import CreateAppointmentModal from '../../components/appointments/CreateAppointmentModal';

export default function MessengerInbox({ clinic, setActiveTab, initialPatientName }) {
  const { showToast, refreshNotifications } = useNotifications();
  const [conversations, setConversations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [channelFilter, setChannelFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [replyText, setReplyText] = useState('');
  const [viewingPatientRecord, setViewingPatientRecord] = useState(null);
  const [showCreateAppointmentModal, setShowCreateAppointmentModal] = useState(false);

  const inFlightRef = useRef(false);
  const abortControllerRef = useRef(null);
  const selectedIdRef = useRef(selectedId);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const mergeLocalMessages = (serverList, currentList) => {
    const currentById = new Map((currentList || []).map((c) => [c.id, c]));
    return serverList.map((srvConv) => {
      const localConv = currentById.get(srvConv.id);
      if (!localConv || !Array.isArray(localConv.messages)) return srvConv;
      const srvMsgs = Array.isArray(srvConv.messages) ? srvConv.messages : [];
      const srvMsgIds = new Set(srvMsgs.map((m) => m.id));
      const srvStaffTexts = new Set(
        srvMsgs.filter((m) => m.sender === 'staff').map((m) => m.text)
      );
      const unsyncedLocal = localConv.messages.filter(
        (m) =>
          m.sender === 'staff' &&
          !srvMsgIds.has(m.id) &&
          !srvStaffTexts.has(m.text)
      );
      if (unsyncedLocal.length === 0) return srvConv;
      const mergedMessages = [...srvMsgs, ...unsyncedLocal];
      const lastMsg = mergedMessages[mergedMessages.length - 1];
      return {
        ...srvConv,
        messages: mergedMessages,
        preview: lastMsg?.text || srvConv.preview,
      };
    });
  };

  const fetchConversations = useCallback(async (isSilent = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const data = await getInboxConversations({ signal: controller.signal });
      if (controller.signal.aborted) return;
      if (data && Array.isArray(data.conversations)) {
        setConversations((prev) => mergeLocalMessages(data.conversations, prev));
        setSelectedId((prev) => {
          if (prev && data.conversations.some((c) => c.id === prev)) return prev;
          if (initialPatientName) {
            const found = data.conversations.find(
              (c) => (c.name || '').toLowerCase() === initialPatientName.toLowerCase()
            );
            if (found) return found.id;
          }
          return data.conversations[0]?.id || null;
        });
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      console.error('Error loading inbox conversations:', err);
    } finally {
      inFlightRef.current = false;
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (!controller.signal.aborted && !isSilent) {
        setIsLoading(false);
      }
    }
  }, [initialPatientName]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchConversations(false);
    });
    const interval = setInterval(() => {
      fetchConversations(true);
    }, 20000);
    return () => {
      active = false;
      clearInterval(interval);
      abortControllerRef.current?.abort();
      inFlightRef.current = false;
    };
  }, [fetchConversations]);

  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      if (channelFilter !== 'All' && (conv.channel || '').toLowerCase() !== channelFilter.toLowerCase()) {
        return false;
      }
      if (statusFilter === 'Unread' && !conv.unread) return false;
      if (statusFilter === 'Needs Staff' && !conv.needsStaff) return false;
      if (statusFilter === 'Resolved' && !conv.resolved) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (conv.name || '').toLowerCase().includes(q);
        const matchPreview = (conv.preview || '').toLowerCase().includes(q);
        const matchService = (conv.requestedService || '').toLowerCase().includes(q);
        if (!matchName && !matchPreview && !matchService) return false;
      }
      return true;
    });
  }, [conversations, channelFilter, statusFilter, searchQuery]);

  const activeConversation = useMemo(() => {
    return (
      conversations.find((c) => c.id === selectedId) ||
      filteredConversations[0] ||
      conversations[0] ||
      null
    );
  }, [conversations, selectedId, filteredConversations]);

  const unreadCount = useMemo(
    () => conversations.filter((c) => c.unread).length,
    [conversations]
  );

  const handleSelectConversation = async (convId) => {
    setSelectedId(convId);
    const target = conversations.find((c) => c.id === convId);
    if (target?.unread) {
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unread: false } : c))
      );
      try {
        await updateInboxConversationStatus({ conversation_id: convId, unread: false });
      } catch {
        // Ignore silent status error
      }
    }
  };

  const handleSendReply = async (e) => {
    if (e) e.preventDefault();
    const text = replyText.trim();
    if (!text || !activeConversation || isSending) return;
    if (text.length > 2000) {
      showToast('Reply message cannot exceed 2000 characters.', 'warning');
      return;
    }

    const targetConvId = activeConversation.id;
    const targetConvName = activeConversation.name;
    setIsSending(true);
    try {
      const res = await sendInboxReply(targetConvId, text);
      const newMsg = res?.message || {
        id: `staff-${Date.now()}`,
        sender: 'staff',
        text,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                preview: text,
                time: 'Just now',
                unread: false,
                messages: [...(c.messages || []), newMsg],
              }
            : c
        )
      );
      if (selectedIdRef.current === targetConvId) {
        setReplyText('');
      }
      const channelInfo = res?.delivered_via ? ` via ${res.delivered_via}` : '';
      showToast(`Reply sent to ${targetConvName}${channelInfo}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to send reply.', 'error');
    } finally {
      setIsSending(false);
    }
  };

  const handleSendPortalLink = async () => {
    if (!activeConversation || isSending) return;
    const slug = clinic?.clinic_slug || clinic?.slug || 'pivodent';
    const portalUrl = `${window.location.origin}/book/${slug}`;
    const text = `Here is our secure Patient Portal link where you can pick your preferred schedule: ${portalUrl}`;

    setIsSending(true);
    try {
      const res = await sendInboxReply(activeConversation.id, text);
      const newMsg = res?.message || {
        id: `portal-${Date.now()}`,
        sender: 'staff',
        text,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? {
                ...c,
                preview: text,
                time: 'Just now',
                unread: false,
                messages: [...(c.messages || []), newMsg],
              }
            : c
        )
      );
      showToast(`Patient Portal link sent to ${activeConversation.name}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to send portal link.', 'error');
    } finally {
      setIsSending(false);
    }
  };

  const handleMarkResolved = async () => {
    if (!activeConversation) return;
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, needsStaff: false, unread: false, resolved: true }
          : c
      )
    );
    try {
      await updateInboxConversationStatus({
        conversation_id: activeConversation.id,
        resolved: true,
        needs_staff: false,
        unread: false,
      });
      showToast(`Marked ${activeConversation.name}'s request as resolved.`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to mark as resolved.', 'error');
    }
  };

  const handleApproveLinkedAppointment = async () => {
    if (!activeConversation?.appointmentId || isApproving) return;
    setIsApproving(true);
    try {
      await updateAppointmentStatus(activeConversation.appointmentId, 'Approved');
      showToast(`Approved ${activeConversation.name}'s appointment!`, 'success');
      await fetchConversations(true);
      if (refreshNotifications) refreshNotifications();
    } catch (err) {
      showToast(err.message || 'Failed to approve appointment.', 'error');
    } finally {
      setIsApproving(false);
    }
  };

  const clinicPageTitle = `${clinic?.clinic_name || 'Dental Clinic'} Patient Communications`;

  if (isLoading) {
    return (
      <div
        className="flex flex-col items-center justify-center py-32 gap-3 text-[#99A1AF]"
        style={{ fontFamily: "'DM Sans', sans-serif" }}
      >
        <div className="w-8 h-8 rounded-full border-2 border-[#1A8A7A] border-t-transparent animate-spin" />
        <p className="text-xs">Loading live patient conversations...</p>
      </div>
    );
  }

  return (
    <div
      className="w-full min-h-full bg-[#f3f8f7] p-[10px] flex flex-col lg:flex-row gap-[10px] items-stretch"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* ══════════════════════════════════════════════════════════════════
          LEFT COLUMN: CONVERSATIONS SIDEBAR (Figma 1764:47496)
      ══════════════════════════════════════════════════════════════════ */}
      <div className="bg-white border border-[#dfeae8] rounded-[16px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] w-full lg:w-[285px] shrink-0 flex flex-col overflow-hidden h-[834px]">
        {/* Header */}
        <div className="flex items-center justify-between px-[16px] pt-[18px] pb-[10px] h-[48px] shrink-0">
          <h2 className="text-[#234946] text-[14px] font-bold leading-[20px]">
            Conversations
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-[#899e9b] text-[10px] font-normal leading-[16px]">
              {unreadCount} unread
            </span>
            <button
              type="button"
              onClick={() => fetchConversations(false)}
              title="Refresh conversations"
              className="text-[#167b77] hover:text-[#0E3F39] text-[11px] font-semibold cursor-pointer"
            >
              ↻
            </button>
          </div>
        </div>

        {/* Channel Filter Buttons (Messenger, Email) */}
        <div className="flex items-center gap-[5px] px-[10px] py-[5px] shrink-0">
          {['Messenger', 'Email'].map((ch) => {
            const isSelected = channelFilter === ch;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(isSelected ? 'All' : ch)}
                className={`h-[22.5px] px-[8px] py-[5px] rounded-[5px] border text-[9px] leading-[10.5px] transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#dff4f2] border-[#147d77] text-[#147d77] font-semibold'
                    : 'bg-white border-[#dce8e6] text-[#617c79] hover:bg-[#f7fbfa]'
                }`}
              >
                {ch}
              </button>
            );
          })}
        </div>

        {/* Status Filter Pills (All, Unread, Needs Staff, Resolved) */}
        <div className="flex items-center gap-[3px] px-[10px] py-[5px] h-[32.5px] shrink-0">
          {['All', 'Unread', 'Needs Staff', 'Resolved'].map((tab) => {
            const isActive = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`h-[22.5px] px-[8px] py-[6px] rounded-[7px] text-[9px] leading-[16px] flex items-center justify-center transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#dff4f2] text-[#147d77] font-medium'
                    : 'text-[#7d9290] hover:bg-[#f3f8f7]'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="p-[10px] shrink-0">
          <div className="bg-[#f9fbfb] border border-[#e0eae9] rounded-[10px] h-[38px] px-[10px] flex items-center gap-[8px] w-full">
            <svg className="size-[16px] text-[#7d9290] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 104.5 4.5a7.5 7.5 0 0012.15 12.15z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patients, appointments..."
              className="bg-transparent border-0 outline-none text-[13px] text-[#315451] placeholder-[#9aabaa] w-full"
            />
          </div>
        </div>

        {/* Conversation Items List */}
        <div className="border-t border-[#edf2f1] flex-1 overflow-y-auto divide-y divide-[#edf2f1]">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-[#7d9290] text-xs space-y-2">
              <p className="font-semibold text-[#234946]">No conversations found</p>
              <p className="text-[11px]">
                When patients message your Facebook Page or book an appointment on the Portal, their threads appear here automatically.
              </p>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const isSelected = activeConversation?.id === conv.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => handleSelectConversation(conv.id)}
                  className={`w-full h-[80px] p-[12px] flex items-start gap-[10px] text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#f0f9f8] border-l-2 border-l-[#2bb5a8]'
                      : 'bg-white hover:bg-[#f9fcfb]'
                  }`}
                >
                  <div
                    className="size-[38px] rounded-[12px] flex items-center justify-center shrink-0"
                    style={{ backgroundColor: conv.avatarBg }}
                  >
                    <span
                      className="text-[9px] font-bold leading-[13.5px]"
                      style={{ color: conv.avatarColor }}
                    >
                      {conv.initials}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col">
                    <div className="flex items-start justify-between gap-2 w-full">
                      <span
                        className={`text-[14px] font-semibold leading-[20px] truncate ${
                          isSelected ? 'text-[#021916]' : 'text-[#2c504d]'
                        }`}
                      >
                        {conv.name}
                      </span>
                      <span className="text-[#94a4a2] text-[8px] leading-[10.5px] shrink-0 pt-1">
                        {conv.time}
                      </span>
                    </div>

                    <p className="text-[#839694] text-[10px] leading-[16px] truncate pt-[2px]">
                      {conv.preview}
                    </p>

                    <div className="flex items-center justify-between gap-[5px] pt-[5px] w-full">
                      <div className="flex items-center gap-[5px]">
                        {conv.needsStaff && (
                          <span className="bg-[#faecd6] text-[#a56b25] text-[7px] font-semibold leading-[9px] px-[6px] py-[3px] rounded-[7px]">
                            Needs staff
                          </span>
                        )}
                        <span className="text-[#90a19f] text-[8px] leading-[9px]">
                          {conv.channel}
                        </span>
                      </div>

                      {conv.unread && !isSelected && (
                        <span className="bg-[#0084ff] size-[7px] rounded-full shrink-0" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          CENTER COLUMN: CHAT THREAD (Figma 1764:47643)
      ══════════════════════════════════════════════════════════════════ */}
      {activeConversation ? (
        <div className="bg-white border border-[#dfeae8] rounded-[16px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex-1 flex flex-col overflow-hidden h-[834px] min-w-0">
          {/* Chat Thread Header */}
          <div className="border-b border-[#e8f0ef] min-h-[66px] px-[16px] py-[11px] flex items-center justify-between gap-[10px] shrink-0">
            <div className="flex items-center gap-[10px] min-w-0">
              <div
                className="size-[38px] rounded-[12px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: activeConversation.headerAvatarBg }}
              >
                <span
                  className="text-[9px] font-bold leading-[13.5px]"
                  style={{ color: activeConversation.headerAvatarColor }}
                >
                  {activeConversation.initials}
                </span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[#294e4b] text-[14px] font-bold leading-[20px] truncate">
                  {activeConversation.name}
                </span>
                <span className="text-[#8ba09d] text-[12px] leading-[16px] truncate">
                  {clinicPageTitle}
                </span>
              </div>
            </div>

            {/* Direct Approve Button if patient has a Pending appointment */}
            {activeConversation.appointmentId &&
              (activeConversation.appointmentStatus || '').toLowerCase() === 'pending' && (
                <button
                  type="button"
                  disabled={isApproving}
                  onClick={handleApproveLinkedAppointment}
                  className="px-3 py-1.5 rounded-lg bg-[#167b77] hover:bg-[#105f5c] text-white text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  {isApproving ? 'Approving...' : '✓ Approve Booking'}
                </button>
              )}
          </div>

          {/* Reply Channel Status Banner */}
          <div className="bg-[#e9f7f5] min-h-[35px] px-[12px] py-[7px] flex items-center justify-center gap-[7px] shrink-0">
            <svg className="size-[15px] text-[#2f7772] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="9" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
            </svg>
            <p className="text-[#2f7772] text-[10px] leading-[12px]">
              Active channel: <span className="font-bold">{activeConversation.channel}</span> ·{' '}
              <span>{activeConversation.linkedAppointment}</span>
            </p>
          </div>

          {/* Messages Scroll Area */}
          <div className="bg-[#fbfdfd] flex-1 overflow-y-auto px-[18px] py-[16px] flex flex-col gap-[12px]">
            {(activeConversation.messages || []).map((msg) => {
              if (msg.sender === 'system') {
                return (
                  <div key={msg.id} className="flex items-center justify-center py-2 w-full">
                    <div className="bg-[#fbf1e4] rounded-[8px] px-[10px] py-[6px] flex items-center gap-[6px]">
                      <span className="text-[#826f52] text-[11px]">→</span>
                      <span className="text-[#826f52] text-[10px] leading-[12px]">
                        {msg.text}
                      </span>
                    </div>
                  </div>
                );
              }

              if (msg.sender === 'bot') {
                return (
                  <div key={msg.id} className="flex flex-col items-start pl-[32px] max-w-[440px]">
                    <span className="text-[#35726e] text-[9px] font-bold leading-[12px] px-[5px] py-[2px]">
                      Chatbot (Auto-Reply)
                    </span>
                    <div className="bg-[#edf0f2] rounded-tl-[16px] rounded-tr-[16px] rounded-br-[16px] rounded-bl-[4px] px-[12px] py-[10px]">
                      <p className="text-[#355350] text-[12px] leading-[16px] whitespace-pre-line">
                        {msg.text}
                      </p>
                    </div>

                    {Array.isArray(msg.quickReplies) && msg.quickReplies.length > 0 && (
                      <div className="flex flex-wrap items-center gap-[5px] pt-[6px]">
                        {msg.quickReplies.map((qr) => (
                          <span
                            key={qr}
                            className="bg-white border border-[#a9d5ee] rounded-[10px] px-[8px] py-[4px] text-[#1673ac] text-[9px] leading-[11px]"
                          >
                            {qr}
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.time && (
                      <span className="text-[#9aa9a7] text-[10px] leading-[16px] pt-[3px]">
                        {msg.time}
                      </span>
                    )}
                  </div>
                );
              }

              if (msg.sender === 'staff') {
                return (
                  <div key={msg.id} className="flex flex-col items-end self-end max-w-[400px]">
                    <div className="bg-[#167b77] text-white rounded-tl-[16px] rounded-tr-[16px] rounded-bl-[16px] rounded-br-[4px] px-[12px] py-[10px]">
                      <p className="text-[12px] leading-[16px] break-words whitespace-pre-line">
                        {msg.text}
                      </p>
                    </div>
                    <span className="text-[#9aa9a7] text-[10px] leading-[16px] pt-[3px]">
                      {msg.time} · Sent by staff
                    </span>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex items-end gap-[7px] max-w-[420px]">
                  <div
                    className="size-[25px] rounded-full flex items-center justify-center shrink-0 mb-4"
                    style={{ backgroundColor: activeConversation.avatarBg }}
                  >
                    <span
                      className="text-[7px] font-bold leading-[9px]"
                      style={{ color: activeConversation.avatarColor }}
                    >
                      {activeConversation.initials}
                    </span>
                  </div>
                  <div className="flex flex-col items-start">
                    <div className="bg-[#edf0f2] rounded-tl-[16px] rounded-tr-[16px] rounded-br-[16px] rounded-bl-[4px] px-[12px] py-[10px]">
                      <p className="text-[#355350] text-[12px] leading-[16px] whitespace-pre-line">
                        {msg.text}
                      </p>
                    </div>
                    {msg.time && (
                      <span className="text-[#9aa9a7] text-[10px] leading-[16px] pt-[3px]">
                        {msg.time}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick Actions Bar (+ Create appointment, Send Patient Portal link, Mark resolved) */}
          <div className="bg-[#f8fbfa] border-t border-[#e6efed] px-[12px] py-[8px] flex flex-wrap items-center gap-[6px] shrink-0">
            <button
              type="button"
              onClick={() => setShowCreateAppointmentModal(true)}
              className="bg-white border border-[#d6e6e4] rounded-[9px] min-h-[30px] px-[14px] flex items-center gap-[7px] text-[#3f6562] text-[10px] font-semibold hover:bg-[#f2f8f7] transition-colors cursor-pointer"
            >
              <span className="text-[13px] font-bold leading-none">+</span>
              <span>Create appointment</span>
            </button>

            <button
              type="button"
              disabled={isSending}
              onClick={handleSendPortalLink}
              className="bg-white border border-[#d6e6e4] rounded-[9px] min-h-[30px] px-[14px] flex items-center justify-center text-[#3f6562] text-[10px] font-semibold hover:bg-[#f2f8f7] transition-colors cursor-pointer disabled:opacity-50"
            >
              Send Patient Portal link
            </button>

            {activeConversation.appointmentId &&
              (activeConversation.appointmentStatus || '').toLowerCase() === 'pending' && (
                <button
                  type="button"
                  disabled={isApproving}
                  onClick={handleApproveLinkedAppointment}
                  className="bg-[#dff4f2] border border-[#147d77] rounded-[9px] min-h-[30px] px-[12px] flex items-center justify-center text-[#147d77] text-[10px] font-bold hover:bg-[#cdece9] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isApproving ? 'Approving...' : 'Approve pending booking'}
                </button>
              )}

            <button
              type="button"
              onClick={handleMarkResolved}
              className="rounded-[9px] min-h-[30px] px-[10px] flex items-center justify-center text-[#177b77] text-[10px] font-semibold hover:bg-[#eaf6f4] transition-colors cursor-pointer"
            >
              Mark resolved
            </button>
          </div>

          {/* Reply Input Footer */}
          <form
            onSubmit={handleSendReply}
            className="border-t border-[#e3eceb] px-[12px] py-[10px] flex items-center gap-[7px] shrink-0"
          >
            <input
              type="text"
              maxLength={2000}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Message ${activeConversation.name} via ${activeConversation.channel}...`}
              className="bg-[#fbfdfd] border border-[#dbe8e6] rounded-[9px] h-[39px] px-[15px] text-[12px] text-[#102f2e] placeholder-[#8fa2a0] flex-1 outline-none focus:border-[#1a8a7a]"
            />
            <button
              type="submit"
              disabled={isSending || !replyText.trim()}
              aria-label="Send reply"
              className="bg-[#0084ff] hover:bg-[#0073e6] rounded-[10px] size-[38px] flex items-center justify-center text-white transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            >
              <svg className="size-[17px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 5l7 7-7 7" />
              </svg>
            </button>
          </form>
        </div>
      ) : (
        <div className="bg-white border border-[#dfeae8] rounded-[16px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex-1 flex flex-col items-center justify-center p-12 text-center h-[834px]">
          <p className="text-sm font-bold text-[#234946]">No conversation selected</p>
          <p className="text-xs text-[#7d9290] mt-1 max-w-sm">
            Select a patient conversation from the left sidebar to view messages, approve bookings, or send a reply.
          </p>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          RIGHT COLUMN: PATIENT CONTEXT PANEL (Figma 1764:47727)
      ══════════════════════════════════════════════════════════════════ */}
      {activeConversation && (
        <div className="bg-white border border-[#dfeae8] rounded-[16px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] w-full lg:w-[285px] shrink-0 flex flex-col p-[20px] h-[834px] overflow-y-auto">
          {/* Avatar + Name + Classification Pill */}
          <div className="flex flex-col items-center pt-[5px] w-full">
            <div
              className="size-[58px] rounded-[17px] flex items-center justify-center"
              style={{ backgroundColor: activeConversation.avatarBg }}
            >
              <span
                className="text-[13px] font-bold leading-[19.5px]"
                style={{ color: activeConversation.avatarColor }}
              >
                {activeConversation.initials}
              </span>
            </div>

            <h3 className="text-[#021916] text-[14px] font-bold leading-[21px] pt-[10px] pb-[6px] text-center">
              {activeConversation.name}
            </h3>

            <span
              className={`px-[8px] py-[3px] rounded-[10px] text-[9px] font-semibold leading-[11px] ${
                activeConversation.classification === 'New'
                  ? 'bg-[#e4ecf7] text-[#5874a3]'
                  : 'bg-[#ddf4e7] text-[#21835d]'
              }`}
            >
              {activeConversation.classification}
            </span>
          </div>

          {/* Definition List */}
          <div className="flex flex-col pt-[18px] w-full divide-y divide-[#edf2f1]">
            <div className="py-[8px] flex flex-col">
              <span className="text-[#95a5a3] text-[8px] uppercase tracking-[0.3px] leading-[9px]">
                Contact
              </span>
              <span className="text-[#102f2e] text-[13px] leading-[20px] pt-[3px] truncate">
                {activeConversation.contactHandle}
              </span>
            </div>

            <div className="py-[8px] flex flex-col">
              <span className="text-[#95a5a3] text-[8px] uppercase tracking-[0.3px] leading-[9px]">
                Linked appointment
              </span>
              <span className="text-[#102f2e] text-[13px] leading-[20px] pt-[3px]">
                {activeConversation.linkedAppointment}
              </span>
            </div>

            <div className="py-[8px] flex flex-col">
              <span className="text-[#95a5a3] text-[8px] uppercase tracking-[0.3px] leading-[9px]">
                Channel
              </span>
              <span className="text-[#102f2e] text-[13px] leading-[20px] pt-[3px]">
                {activeConversation.channel}
              </span>
            </div>

            <div className="py-[8px] flex flex-col">
              <span className="text-[#95a5a3] text-[8px] uppercase tracking-[0.3px] leading-[9px]">
                Appointment source
              </span>
              <span className="text-[#102f2e] text-[13px] leading-[20px] pt-[3px]">
                {activeConversation.source}
              </span>
            </div>

            <div className="py-[8px] flex flex-col">
              <span className="text-[#95a5a3] text-[8px] uppercase tracking-[0.3px] leading-[9px]">
                Requested service
              </span>
              <span className="text-[#102f2e] text-[13px] leading-[20px] pt-[3px]">
                {activeConversation.requestedService}
              </span>
            </div>

            <div className="py-[8px] flex flex-col">
              <span className="text-[#95a5a3] text-[8px] uppercase tracking-[0.3px] leading-[9px]">
                Last visit
              </span>
              <span className="text-[#102f2e] text-[13px] leading-[20px] pt-[3px]">
                {activeConversation.lastVisit}
              </span>
            </div>

            <div className="py-[8px] flex flex-col border-b border-[#edf2f1]">
              <span className="text-[#95a5a3] text-[8px] uppercase tracking-[0.3px] leading-[9px]">
                No-show count
              </span>
              <span className="text-[#102f2e] text-[13px] leading-[20px] pt-[3px]">
                {activeConversation.noShowCount}
              </span>
            </div>
          </div>

          {/* Right Panel Action Buttons */}
          <div className="flex flex-col gap-[6px] pt-[18px] w-full">
            {activeConversation.patientId && (
              <button
                type="button"
                onClick={() =>
                  setViewingPatientRecord({
                    id: activeConversation.patientId,
                    full_name: activeConversation.name,
                    phone: activeConversation.phone,
                    email: activeConversation.email,
                    patient_type: activeConversation.classification,
                  })
                }
                className="bg-white border border-[#d6e6e4] rounded-[9px] min-h-[36px] px-[14px] text-[#416563] text-[11px] font-semibold hover:bg-[#f2f8f7] transition-colors cursor-pointer w-full"
              >
                Open patient record
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCreateAppointmentModal(true)}
              className="bg-white border border-[#d6e6e4] rounded-[9px] min-h-[36px] px-[14px] text-[#416563] text-[11px] font-semibold hover:bg-[#f2f8f7] transition-colors cursor-pointer w-full"
            >
              Create appointment
            </button>

            <button
              type="button"
              onClick={handleMarkResolved}
              className="bg-white border border-[#d6e6e4] rounded-[9px] min-h-[36px] px-[14px] text-[#416563] text-[11px] font-semibold hover:bg-[#f2f8f7] transition-colors cursor-pointer w-full"
            >
              Mark resolved
            </button>
          </div>
        </div>
      )}

      {/* Create Appointment Modal */}
      <CreateAppointmentModal
        isOpen={showCreateAppointmentModal}
        onClose={() => setShowCreateAppointmentModal(false)}
        initialPatient={
          activeConversation
            ? {
                name: activeConversation.name,
                phone: activeConversation.phone,
                requestedService: activeConversation.requestedService,
              }
            : null
        }
        onCreated={() => fetchConversations(true)}
        onCheckCalendar={() => {
          setShowCreateAppointmentModal(false);
          if (setActiveTab) setActiveTab('schedule');
        }}
      />

      {/* Patient Record Modal */}
      {viewingPatientRecord && (
        <PatientModal
          patient={viewingPatientRecord}
          onClose={() => setViewingPatientRecord(null)}
        />
      )}
    </div>
  );
}
