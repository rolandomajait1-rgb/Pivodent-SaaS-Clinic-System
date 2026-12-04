import assets from '../../assets';
import { getRoleConfig } from '../../utils/permissions';

const NAV_ITEMS = [
  { id: 'overview',  label: 'Dashboard',           icon: assets.figmaNavDashboard },
  { id: 'inbox',     label: 'Messenger Inbox',     icon: assets.figmaSettingsChannels },
  { id: 'schedule',  label: 'Appointments',        icon: assets.figmaNavAppointments },
  { id: 'patients',  label: 'Patients',            icon: assets.figmaNavPatients },
  { id: 'reports',   label: 'Reports & Analytics', icon: assets.figmaNavReports },
  { id: 'staff',     label: 'Access Control',      icon: assets.figmaNavAccess },
  { id: 'settings',  label: 'Clinic Settings',     icon: assets.figmaNavSettings },
];

const ACTIVE_NAV_STYLE = {
  background:
    'linear-gradient(#FFFFFF, #FFFFFF) padding-box, linear-gradient(90deg, #FFFFFF 0%, #0F3E38 100%) border-box',
  border: '1.5px solid transparent',
  borderRadius: 8,
  boxShadow: '0px 4px 14px rgba(15, 62, 56, 0.08), 0px 1px 3px rgba(0, 0, 0, 0.04)',
};

const INACTIVE_NAV_STYLE = {
  border: '1.5px solid transparent',
  borderRadius: 8,
};

export default function Sidebar({ activeTab, setActiveTab, onLogout, clinic, user }) {
  const roleConfig = getRoleConfig(user);
  const visibleNavItems = NAV_ITEMS.filter((item) => roleConfig.allowedTabs.includes(item.id));
  const getNavLabel = (item) =>
    roleConfig.roleKey === 'dentist' && item.id === 'patients' ? 'My Patients' : item.label;

  return (
    <aside
      className="hidden md:flex flex-col items-center h-screen bg-white shrink-0 w-[260px] py-[20px] gap-[25px] relative select-none border-r border-[#e4eeed]"
      style={{
        fontFamily: "'DM Sans', sans-serif",
        boxShadow: 'inset 0px 1px 5px 0px rgba(0, 0, 0, 0.08)',
      }}
    >
      {/* Brand Header (Figma I1294:30914;1294:22697) */}
      <div className="flex items-center gap-[12px] px-[26px] py-[15px] w-full shrink-0">
        <div className="bg-white rounded-[12px] size-[50px] relative overflow-hidden shrink-0 shadow-[0px_1px_3.8px_0px_rgba(0,0,0,0.12)] flex items-center justify-center">
          <img
            src={assets.dashboardLogo || assets.pivodentLogo}
            alt="Pivodent"
            className="w-[38px] h-[37px] object-contain rounded-[4px]"
          />
        </div>
        <div className="flex flex-col items-start min-w-0">
          <span className="text-[#0c3433] text-[17px] font-bold leading-[22px] tracking-[0.01em]">
            PIVODENT
          </span>
          <span className="text-[#98aba0] text-[11px] font-normal leading-[14px] truncate max-w-[140px]">
            {clinic?.clinic_name || 'Dental Clinic'}
          </span>
        </div>
      </div>

      {/* Main Navigation (Figma I1294:30914;436:16358) */}
      <nav className="flex-1 flex flex-col gap-[20px] w-[204px] items-start" aria-label="Main navigation">
        {visibleNavItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-tour={`nav-${item.id}`}
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              style={isActive ? ACTIVE_NAV_STYLE : INACTIVE_NAV_STYLE}
              className={`w-full flex items-center gap-[12px] px-[16px] py-[10px] transition-all duration-150 cursor-pointer group ${
                isActive ? '' : 'hover:bg-[#eef6f5]'
              }`}
            >
              <div className="size-[17px] flex items-center justify-center shrink-0">
                <img
                  src={item.icon}
                  alt=""
                  className={`size-[17px] object-contain transition-opacity ${
                    isActive ? 'opacity-100' : 'opacity-85 group-hover:opacity-100'
                  }`}
                />
              </div>
              <span
                className={`text-[14px] leading-[20px] whitespace-nowrap text-left transition-colors ${
                  isActive
                    ? 'text-[#021916] font-semibold'
                    : 'text-[#315451] font-medium group-hover:text-[#0F3E38]'
                }`}
              >
                {getNavLabel(item)}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Footer / Sign Out Section (Figma I1294:30914;441:20367) */}
      <div className="mt-auto w-[204px] py-[5px]">
        <button
          type="button"
          onClick={onLogout}
          style={INACTIVE_NAV_STYLE}
          className="w-full flex items-center gap-[10px] px-[16px] py-[10px] transition-all duration-150 cursor-pointer group hover:bg-[#eef6f5]"
        >
          <div className="size-[16px] flex items-center justify-center shrink-0">
            <img
              src={assets.figmaNavSignout}
              alt=""
              className="size-[16px] object-contain opacity-85 group-hover:opacity-100 transition-opacity"
            />
          </div>
          <span className="text-[#315451] group-hover:text-[#0F3E38] text-[14px] font-medium leading-[20px] transition-colors">
            Sign out
          </span>
        </button>
      </div>
    </aside>
  );
}
