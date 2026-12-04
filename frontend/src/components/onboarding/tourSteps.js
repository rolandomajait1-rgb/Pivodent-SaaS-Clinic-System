import { getRoleConfig } from '../../utils/permissions';

/**
 * Deterministic localStorage key used to track whether a specific user
 * has already completed or dismissed the Quick Start walkthrough.
 */
export function getTourStorageKey(user) {
  const identifier = user?.id ?? user?.email ?? 'guest';
  return `pivodent_system_tour_seen_v1_${String(identifier).toLowerCase()}`;
}

/**
 * Builds ultra-short, role-tailored Quick Start spotlight steps.
 * Every step uses a single scannable sentence (max ~10-12 words)
 * walking through the core clinic workflow.
 */
export function buildTourSteps({ user }) {
  const roleConfig = getRoleConfig(user);
  const roleKey = roleConfig.roleKey;
  const allowedTabs = roleConfig.allowedTabs || ['overview'];
  const firstName = user?.name
    ? user.name.replace(/^Dr\.\s*/i, '').trim().split(' ')[0]
    : 'there';

  const overviewCopy = {
    owner: `Hi ${firstName}! This is your Dashboard — track bookings, revenue, and follow-ups here.`,
    admin: `Hi ${firstName}! This is your Dashboard — track requests, cancellations, and today’s schedule.`,
    dentist: `Hi ${firstName}! This is your Dashboard — view today’s patients and completed visits here.`,
    assistant: `Hi ${firstName}! This is your Queue Board — move arrivals from Waiting to Done here.`,
  };

  const steps = [
    {
      id: 'nav-overview',
      target: '[data-tour="nav-overview"]',
      placement: 'right',
      tab: 'overview',
      icon: 'dashboard',
      title: roleKey === 'assistant' ? 'Live Queue Board' : 'Dashboard',
      description: overviewCopy[roleKey] || overviewCopy.owner,
    },
  ];

  if (allowedTabs.includes('inbox')) {
    steps.push({
      id: 'nav-inbox',
      target: '[data-tour="nav-inbox"]',
      placement: 'right',
      tab: 'inbox',
      icon: 'chat',
      title: 'Messenger Inbox',
      description: 'Reply to patient chats and approve booking requests.',
    });
  }

  if (allowedTabs.includes('schedule')) {
    steps.push({
      id: 'nav-schedule',
      target: '[data-tour="nav-schedule"]',
      placement: 'right',
      tab: 'schedule',
      icon: 'calendar',
      title: 'Appointments',
      description:
        roleKey === 'dentist'
          ? 'Follow your schedule and check real-time visit status.'
          : 'Book walk-ins and update visit status in one click.',
    });
  }

  if (allowedTabs.includes('patients')) {
    steps.push({
      id: 'nav-patients',
      target: '[data-tour="nav-patients"]',
      placement: 'right',
      tab: 'patients',
      icon: 'patients',
      title: roleKey === 'dentist' ? 'My Patients' : 'Patients',
      description:
        roleKey === 'assistant'
          ? 'Look up patient records and keep contact info updated.'
          : 'Access visit history, SOAP notes, and prescriptions.',
    });
  }

  if (allowedTabs.includes('reports')) {
    steps.push({
      id: 'nav-reports',
      target: '[data-tour="nav-reports"]',
      placement: 'right',
      tab: 'reports',
      icon: 'reports',
      title: 'Reports & Analytics',
      description: 'Track revenue, visit trends, and printable clinic summaries.',
    });
  }

  if (allowedTabs.includes('staff')) {
    steps.push({
      id: 'nav-staff',
      target: '[data-tour="nav-staff"]',
      placement: 'right',
      tab: 'staff',
      icon: 'staff',
      title: 'Access Control',
      description: 'Invite dentists and staff with role-based permissions.',
    });
  }

  if (allowedTabs.includes('settings')) {
    steps.push({
      id: 'nav-settings',
      target: '[data-tour="nav-settings"]',
      placement: 'right',
      tab: 'settings',
      icon: 'settings',
      title: 'Clinic Settings',
      description: 'Set services, pricing, hours, and Messenger AI.',
    });
  }

  steps.push({
    id: 'header-actions',
    target: '[data-tour="header-actions"]',
    placement: 'bottom-end',
    tab: 'overview',
    icon: 'bell',
    title: 'Alerts & Help',
    description: 'Check live alerts here or click ? anytime to replay.',
  });

  return steps;
}
