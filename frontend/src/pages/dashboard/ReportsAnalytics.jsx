import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { getAnalytics } from '../../api';
import { useNotifications } from '../../context/NotificationContext';
import { escapeHtml } from '../../validation/schemas';
import { safeStorageGet } from '../../utils/storage';

// Downloaded Figma Assets
import figmaBuilderIcon from '../../assets/dashboard/clinic-owner/figma-report-builder.svg';
import figmaReportAppts from '../../assets/dashboard/clinic-owner/figma-report-appointments.svg';
import figmaReportCompleted from '../../assets/dashboard/clinic-owner/figma-report-completed.svg';
import figmaReportNoShow from '../../assets/dashboard/clinic-owner/figma-report-noshow.svg';
import figmaReportRevenue from '../../assets/dashboard/clinic-owner/figma-report-revenue.svg';
import pivodentLogoImg from '../../assets/dashboard/clinic-owner/Pivodent 2.png';

const SERVICE_COLORS = ['#176f6a', '#2bb5a8', '#73cbc4', '#a9ddd9'];

const DATE_PRESETS = [
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'year', label: 'This Year' },
  { id: 'last_year', label: 'Last Year' },
  { id: 'custom', label: 'Custom Range' },
];

const WIDGET_DEFINITIONS = [
  { key: 'appointmentTrend', label: 'Appointment trend' },
  { key: 'revenueTrend', label: 'Revenue trend' },
  { key: 'serviceDistribution', label: 'Service distribution' },
  { key: 'peakHours', label: 'Peak hours' },
  { key: 'patientSegmentation', label: 'Patient segmentation' },
  { key: 'peakDays', label: 'Peak days' },
];

function getPresetQuery(presetId, customStart, customEnd) {
  const now = new Date();
  const fmt = (d) => d.toISOString().split('T')[0];

  if (presetId === 'week') {
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay());
    return { range: 'custom', startDate: fmt(start), endDate: fmt(now) };
  }
  if (presetId === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { range: 'custom', startDate: fmt(start), endDate: fmt(now) };
  }
  if (presetId === 'last_month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { range: 'custom', startDate: fmt(start), endDate: fmt(end) };
  }
  if (presetId === 'year') {
    return { range: 'year' };
  }
  if (presetId === 'last_year') {
    const y = now.getFullYear() - 1;
    return { range: 'custom', startDate: `${y}-01-01`, endDate: `${y}-12-31` };
  }
  if (presetId === 'custom') {
    return { range: 'custom', startDate: customStart, endDate: customEnd };
  }
  return { range: '6months' };
}

export default function ReportsAnalytics() {
  const { showToast } = useNotifications();

  // Filter preset: 'week' | 'month' | 'last_month' | 'year' | 'last_year' | 'custom'
  const [activePreset, setActivePreset] = useState('month');
  const [customStartDate, setCustomStartDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().split('T')[0];
  });
  const [customEndDate, setCustomEndDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [showCustomPicker, setShowCustomPicker] = useState(false);

  // Analytics Data State
  const [analyticsData, setAnalyticsData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  // Report Builder Drawer State (Figma 1536:29676)
  const [showReportBuilder, setShowReportBuilder] = useState(false);
  const [enabledWidgets, setEnabledWidgets] = useState({
    appointmentTrend: true,
    revenueTrend: true,
    serviceDistribution: true,
    peakHours: true,
    patientSegmentation: true,
    peakDays: true,
  });

  // Export PDF Preview Modal State (Figma 1536:28998)
  const [showExportModal, setShowExportModal] = useState(false);

  // Interactive Hover Tooltips
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState(null);
  const [hoveredRevIdx, setHoveredRevIdx] = useState(null);
  const [hoveredHourIdx, setHoveredHourIdx] = useState(null);
  const [hoveredDayIdx, setHoveredDayIdx] = useState(null);

  const clinicInfo = useMemo(() => safeStorageGet('clinic', {}) || {}, []);
  const customAbortRef = useRef(null);

  useEffect(() => {
    return () => {
      customAbortRef.current?.abort();
    };
  }, []);

  const fetchAnalytics = useCallback(
    async (presetId, cStart = customStartDate, cEnd = customEndDate) => {
      customAbortRef.current?.abort();
      const controller = new AbortController();
      customAbortRef.current = controller;
      try {
        const query = getPresetQuery(presetId, cStart, cEnd);
        const data = await getAnalytics(query.range, {
          startDate: query.startDate,
          endDate: query.endDate,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setAnalyticsData(data);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        console.error('Error fetching analytics:', err);
        showToast('Failed to load analytics data.', 'error');
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [customStartDate, customEndDate, showToast]
  );

  useEffect(() => {
    if (activePreset === 'custom') return undefined;
    const controller = new AbortController();
    const query = getPresetQuery(activePreset, customStartDate, customEndDate);
    getAnalytics(query.range, {
      startDate: query.startDate,
      endDate: query.endDate,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setAnalyticsData(data);
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        console.error('Error fetching analytics:', err);
        showToast('Failed to load analytics data.', 'error');
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [activePreset, customStartDate, customEndDate, showToast]);

  const handleSelectPreset = (id) => {
    setActivePreset(id);
    if (id === 'custom') {
      setShowCustomPicker(true);
    } else {
      setIsLoading(true);
      setShowCustomPicker(false);
    }
  };

  const handleApplyCustomRange = () => {
    if (!customStartDate || !customEndDate) {
      return showToast('Please select both start and end dates.', 'warning');
    }
    if (customStartDate > customEndDate) {
      return showToast('Start date cannot be after end date.', 'warning');
    }
    setIsLoading(true);
    fetchAnalytics('custom', customStartDate, customEndDate);
    setShowCustomPicker(false);
  };

  const toggleWidget = (key) => {
    setEnabledWidgets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Derived Metrics
  const metrics = useMemo(() => {
    const m = analyticsData?.metrics || {};
    return {
      totalAppointments: Number(m.totalAppointments ?? 0),
      completedAppointments: Number(m.completedAppointments ?? 0),
      completionRate: Number(m.completionRate ?? 0),
      noShowRate: Number(m.noShowRate ?? 0),
      totalRevenue: Number(m.totalRevenue ?? 0),
      revenueGrowth: Number(m.revenueGrowth ?? 0),
    };
  }, [analyticsData]);

  // Trends Array (monthly/daily points)
  const trendData = useMemo(() => {
    if (analyticsData?.monthlyTrends && analyticsData.monthlyTrends.length > 0) {
      return analyticsData.monthlyTrends;
    }
    if (activePreset === 'week') {
      return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => ({
        month: day,
        appointments: 0,
        noShows: 0,
        revenue: 0,
      }));
    }
    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'].map((m) => ({
      month: m,
      appointments: 0,
      noShows: 0,
      revenue: 0,
    }));
  }, [analyticsData, activePreset]);

  const maxTrendAppointments = useMemo(() => {
    const m = trendData.reduce((acc, item) => Math.max(acc, Number(item.appointments || 0), Number(item.noShows || 0)), 0);
    return m > 0 ? m : 1;
  }, [trendData]);

  const maxRevenueVal = useMemo(() => {
    const m = trendData.reduce((acc, item) => Math.max(acc, Number(item.revenue || 0)), 0);
    return m > 0 ? m : 1;
  }, [trendData]);

  // Revenue Line Path coordinates (viewBox 500 x 160, padding top 20 bottom 20)
  const revenuePoints = useMemo(() => {
    const count = Math.max(1, trendData.length);
    return trendData.map((d, i) => {
      const x = count === 1 ? 250 : 16 + (i / (count - 1)) * (500 - 32);
      const val = Number(d.revenue || 0);
      const y = 140 - (val / maxRevenueVal) * 110;
      return { x, y, val, label: d.month };
    });
  }, [trendData, maxRevenueVal]);

  const revenuePathD = useMemo(() => {
    if (revenuePoints.length === 0) return '';
    return revenuePoints.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
  }, [revenuePoints]);

  const revenueAreaD = useMemo(() => {
    if (revenuePoints.length === 0) return '';
    const first = revenuePoints[0];
    const last = revenuePoints[revenuePoints.length - 1];
    return `${revenuePathD} L ${last.x} 150 L ${first.x} 150 Z`;
  }, [revenuePathD, revenuePoints]);

  // Service Distribution
  const serviceDistribution = useMemo(() => {
    const raw = analyticsData?.serviceDistribution || [];
    if (raw.length > 0) return raw;
    return [];
  }, [analyticsData]);

  const totalServiceCount = useMemo(() => {
    const sum = serviceDistribution.reduce((acc, s) => acc + Number(s.count || 0), 0);
    return sum || metrics.completedAppointments || 0;
  }, [serviceDistribution, metrics.completedAppointments]);

  const serviceSegments = useMemo(() => {
    const radius = 57;
    const circumference = 2 * Math.PI * radius;
    return serviceDistribution.slice(0, 4).reduce(
      (acc, item, idx) => {
        const pct = Number(item.percentage || 0);
        const length = (pct / 100) * circumference;
        const seg = {
          ...item,
          color: SERVICE_COLORS[idx % SERVICE_COLORS.length],
          dasharray: `${length} ${circumference}`,
          dashoffset: -acc.offset,
        };
        return {
          offset: acc.offset + length,
          list: [...acc.list, seg],
        };
      },
      { offset: 0, list: [] }
    ).list;
  }, [serviceDistribution]);

  // Peak Hours
  const peakHours = useMemo(() => {
    const raw = analyticsData?.peakHours || [];
    if (raw.length > 0) {
      return raw.map((h) => ({
        ...h,
        shortLabel: String(h?.hour ?? '').replace('AM', 'A').replace('PM', 'P'),
      }));
    }
    return ['8A', '9A', '10A', '11A', '12P', '1P', '2P', '3P', '4P', '5P'].map((shortLabel) => ({
      hour: shortLabel,
      shortLabel,
      count: 0,
    }));
  }, [analyticsData]);

  const maxPeakHour = useMemo(() => {
    const m = peakHours.reduce((acc, h) => Math.max(acc, Number(h.count || 0)), 0);
    return m > 0 ? m : 1;
  }, [peakHours]);

  const peakHoursSummary = useMemo(() => {
    const sorted = [...peakHours].sort((a, b) => Number(b.count || 0) - Number(a.count || 0));
    const busiest = sorted[0]?.count > 0 ? sorted[0].hour : '10:00 AM';
    const secondary = sorted[1]?.count > 0 ? sorted[1].hour : '2:00 PM';
    return { busiest, secondary, avgWait: '11 min' };
  }, [peakHours]);

  // Patient Segmentation
  const patientSegmentation = useMemo(() => {
    const seg = analyticsData?.patientSegmentation || {};
    const newPatients = Number(seg.newPatients ?? 0);
    const returningPatients = Number(seg.returningPatients ?? 0);
    const total = newPatients + returningPatients;
    const newPercentage = total > 0 ? Number(seg.newPercentage ?? Math.round((newPatients / total) * 100)) : 0;
    const returningPercentage = total > 0 ? Number(seg.returningPercentage ?? Math.round((returningPatients / total) * 100)) : 0;
    return { newPatients, returningPatients, newPercentage, returningPercentage, total };
  }, [analyticsData]);

  // Peak Days
  const peakDays = useMemo(() => {
    const raw = analyticsData?.peakDays || [];
    if (raw.length > 0) return raw.slice(0, 6);
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => ({ day, count: 0 }));
  }, [analyticsData]);

  const maxPeakDay = useMemo(() => {
    const m = peakDays.reduce((acc, d) => Math.max(acc, Number(d.count || 0)), 0);
    return m > 0 ? m : 1;
  }, [peakDays]);

  const peakDaysSummary = useMemo(() => {
    const fullNames = {
      Mon: 'Monday',
      Tue: 'Tuesday',
      Wed: 'Wednesday',
      Thu: 'Thursday',
      Fri: 'Friday',
      Sat: 'Saturday',
      Sun: 'Sunday',
    };
    const sorted = [...peakDays].sort((a, b) => Number(b.count || 0) - Number(a.count || 0));
    const total = peakDays.reduce((acc, d) => acc + Number(d.count || 0), 0);
    const avg = peakDays.length > 0 ? Math.round(total / peakDays.length) : 0;
    const busiest = sorted[0]?.count > 0 ? fullNames[sorted[0].day] || sorted[0].day : '—';
    const quietest = sorted[sorted.length - 1]?.count >= 0 && total > 0
      ? fullNames[sorted[sorted.length - 1].day] || sorted[sorted.length - 1].day
      : '—';
    return { busiest, avg, quietest };
  }, [peakDays]);

  const activePresetLabel = useMemo(() => {
    if (activePreset === 'custom') return `${customStartDate} – ${customEndDate}`;
    return DATE_PRESETS.find((p) => p.id === activePreset)?.label || 'This Month';
  }, [activePreset, customStartDate, customEndDate]);

  const enabledWidgetCount = useMemo(
    () => Object.values(enabledWidgets).filter(Boolean).length,
    [enabledWidgets]
  );

  const avgPerVisit = useMemo(() => {
    if (metrics.completedAppointments <= 0) return 0;
    return Math.round(metrics.totalRevenue / metrics.completedAppointments);
  }, [metrics]);

  // Actual Printable PDF Window Trigger
  const handlePrintPdf = () => {
    const clinicName = clinicInfo.clinic_name || clinicInfo.name || 'Pivodent Dental Clinic';
    const clinicAddress = clinicInfo.address || 'Main Branch';
    const clinicPhone = clinicInfo.contact_number || clinicInfo.phone || '';
    const todayStr = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const printWin = window.open('', '_blank', 'width=900,height=900');
    if (!printWin) {
      showToast('Pop-up blocker is active. Please allow pop-ups to export the PDF report.', 'warning');
      return;
    }

    const safeClinicName = escapeHtml(clinicName);
    const safeClinicAddress = escapeHtml(clinicAddress);
    const safeClinicPhone = escapeHtml(clinicPhone);
    const safePresetLabel = escapeHtml(activePresetLabel);
    const safeTodayStr = escapeHtml(todayStr);

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Operations Report - ${safeClinicName}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap');
            body { font-family: 'DM Sans', sans-serif; color: #102f2e; padding: 36px; margin: 0; background: #fff; }
            .header { border-bottom: 2px solid #267f7a; padding-bottom: 18px; margin-bottom: 22px; display: flex; justify-content: space-between; align-items: center; }
            .brand { font-size: 18px; font-weight: 700; color: #0c3433; }
            .brand-sub { font-size: 11px; color: #7d9290; }
            .clinic-meta { text-align: right; font-size: 11px; color: #8a9c9a; }
            .clinic-meta strong { color: #143c3b; display: block; font-size: 13px; }
            .tag { color: #17918c; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
            h1 { font-size: 28px; font-weight: 400; margin: 4px 0; color: #102f2e; }
            .sub { font-size: 12px; color: #7d9290; margin-bottom: 20px; }
            .kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 24px; }
            .kpi-box { background: #edf7f6; border-radius: 8px; padding: 14px; }
            .kpi-label { font-size: 10px; color: #718a88; }
            .kpi-val { font-size: 18px; font-weight: 700; color: #143c3b; margin-top: 4px; }
            .sections { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
            .card { border: 1px solid #dfe8e7; border-radius: 8px; padding: 14px; }
            .card h3 { margin: 0 0 10px 0; font-size: 14px; font-weight: 500; color: #102f2e; }
            .stat-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
            .stat-label { font-size: 10px; color: #7d9290; }
            .stat-val { font-size: 13px; font-weight: 700; color: #3f6562; margin-top: 3px; }
            .footer { border-top: 1px solid #dfe8e7; margin-top: 26px; padding-top: 10px; font-size: 10px; color: #9ba9a8; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="brand">PIVODENT</div>
              <div class="brand-sub">Dental Clinic</div>
            </div>
            <div class="clinic-meta">
              <strong>${safeClinicName}</strong>
              ${safeClinicAddress}${safeClinicPhone ? ` · ${safeClinicPhone}` : ''}
            </div>
          </div>
          <div class="tag">OPERATIONS REPORT</div>
          <h1>Clinic Analytics (${safePresetLabel})</h1>
          <div class="sub">All enabled report data · Generated ${safeTodayStr}</div>
          <div class="kpi-grid">
            <div class="kpi-box"><div class="kpi-label">Appointments</div><div class="kpi-val">${escapeHtml(metrics.totalAppointments)}</div></div>
            <div class="kpi-box"><div class="kpi-label">Completed</div><div class="kpi-val">${escapeHtml(metrics.completedAppointments)}</div></div>
            <div class="kpi-box"><div class="kpi-label">Revenue</div><div class="kpi-val">₱${escapeHtml(metrics.totalRevenue.toLocaleString())}</div></div>
          </div>
          <div class="sections">
            ${enabledWidgets.revenueTrend ? `
              <div class="card">
                <h3>Revenue trend</h3>
                <div class="stat-row">
                  <div><div class="stat-label">Estimated revenue</div><div class="stat-val">₱${escapeHtml(metrics.totalRevenue.toLocaleString())}</div></div>
                  <div><div class="stat-label">Average per visit</div><div class="stat-val">₱${escapeHtml(avgPerVisit.toLocaleString())}</div></div>
                  <div><div class="stat-label">Completed services</div><div class="stat-val">${escapeHtml(metrics.completedAppointments)}</div></div>
                </div>
              </div>` : ''}
            ${enabledWidgets.serviceDistribution ? `
              <div class="card">
                <h3>Service distribution</h3>
                <div class="stat-row">
                  ${serviceDistribution.slice(0, 3).map(s => `<div><div class="stat-label">${escapeHtml(s?.name)}</div><div class="stat-val">${escapeHtml(s?.percentage)}%</div></div>`).join('') || '<div><div class="stat-label">No services</div><div class="stat-val">—</div></div>'}
                </div>
              </div>` : ''}
            ${enabledWidgets.peakHours ? `
              <div class="card">
                <h3>Peak hours</h3>
                <div class="stat-row">
                  <div><div class="stat-label">Busiest window</div><div class="stat-val">${escapeHtml(peakHoursSummary.busiest)}</div></div>
                  <div><div class="stat-label">Secondary peak</div><div class="stat-val">${escapeHtml(peakHoursSummary.secondary)}</div></div>
                  <div><div class="stat-label">Average wait</div><div class="stat-val">${escapeHtml(peakHoursSummary.avgWait)}</div></div>
                </div>
              </div>` : ''}
            ${enabledWidgets.patientSegmentation ? `
              <div class="card">
                <h3>Patient segmentation</h3>
                <div class="stat-row">
                  <div><div class="stat-label">New patients</div><div class="stat-val">${escapeHtml(patientSegmentation.newPatients)}</div></div>
                  <div><div class="stat-label">Returning patients</div><div class="stat-val">${escapeHtml(patientSegmentation.returningPatients)}</div></div>
                  <div><div class="stat-label">Return rate</div><div class="stat-val">${escapeHtml(patientSegmentation.returningPercentage)}%</div></div>
                </div>
              </div>` : ''}
            ${enabledWidgets.peakDays ? `
              <div class="card">
                <h3>Peak days</h3>
                <div class="stat-row">
                  <div><div class="stat-label">Busiest day</div><div class="stat-val">${escapeHtml(peakDaysSummary.busiest)}</div></div>
                  <div><div class="stat-label">Average visits</div><div class="stat-val">${escapeHtml(peakDaysSummary.avg)}</div></div>
                  <div><div class="stat-label">Quietest day</div><div class="stat-val">${escapeHtml(peakDaysSummary.quietest)}</div></div>
                </div>
              </div>` : ''}
          </div>
          <div class="footer">Confidential · ${safeClinicName} · ${escapeHtml(enabledWidgetCount)} enabled widgets</div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `;

    printWin.document.write(html);
    printWin.document.close();
  };

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[#f3f8f7] p-4 sm:px-[20px] sm:py-[15px] gap-[15px] overflow-x-hidden"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* ── Filter Pills & Action Buttons Row (Figma 1535:25532 / 1536:26526) ── */}
      <div className="flex flex-wrap items-center justify-between gap-[10px] w-full">
        {/* Left: Preset Pills */}
        <div className="flex flex-wrap items-center gap-[10px]">
          {DATE_PRESETS.map((preset) => {
            const isActive = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`p-[10px] rounded-[5px] text-[12px] font-medium leading-[16px] shadow-[0px_3px_5px_0px_rgba(36,95,89,0.03)] transition-all cursor-pointer select-none whitespace-nowrap ${
                  isActive
                    ? 'bg-[#ddf3f1] border border-[#1a8a7a] text-[#1a8a7a]'
                    : 'bg-white border border-transparent text-[#3f6562] hover:bg-[#f7faf9]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Right: Report Builder & Export PDF Buttons */}
        <div className="flex items-center gap-[10px] ml-auto">
          <button
            type="button"
            onClick={() => setShowReportBuilder(true)}
            className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[15px] flex items-center justify-center gap-[8px] text-[#3f6562] text-[14px] font-bold leading-[20px] hover:bg-[#f7faf9] transition-colors cursor-pointer select-none"
          >
            <img src={figmaBuilderIcon} alt="" className="size-[15px]" />
            <span>Report builder</span>
          </button>

          <button
            type="button"
            onClick={() => setShowExportModal(true)}
            className="h-[40px] px-[15px] rounded-[10px] border border-[#218f8a] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_0px_rgba(36,140,135,0.18)] hover:opacity-95 transition-all cursor-pointer select-none"
            style={{
              backgroundImage: 'linear-gradient(165.56deg, rgb(22, 133, 128) 0%, rgb(85, 198, 194) 100%)',
            }}
          >
            Export PDF
          </button>
        </div>
      </div>

      {/* Custom Date Range Inline Bar (when Custom Range is selected) */}
      {showCustomPicker && (
        <div className="bg-white border border-[#dfeae8] rounded-[10px] p-3.5 flex flex-wrap items-center gap-3 shadow-[0px_3px_5px_0px_rgba(36,95,89,0.03)]">
          <span className="text-[12px] font-semibold text-[#3f6562]">Custom date range:</span>
          <input
            type="date"
            value={customStartDate}
            onChange={(e) => setCustomStartDate(e.target.value)}
            className="h-[34px] px-3 rounded-[7px] border border-[#dbe8e6] text-[12px] text-[#102f2e] bg-[#fbfdfd] focus:outline-none focus:border-[#1a8a7a]"
          />
          <span className="text-[12px] text-[#7d9290]">to</span>
          <input
            type="date"
            value={customEndDate}
            onChange={(e) => setCustomEndDate(e.target.value)}
            className="h-[34px] px-3 rounded-[7px] border border-[#dbe8e6] text-[12px] text-[#102f2e] bg-[#fbfdfd] focus:outline-none focus:border-[#1a8a7a]"
          />
          <button
            type="button"
            onClick={handleApplyCustomRange}
            className="h-[34px] px-4 rounded-[7px] bg-[#1a8a7a] hover:bg-[#146e61] text-white text-[12px] font-semibold transition-colors cursor-pointer"
          >
            Apply Range
          </button>
        </div>
      )}

      {/* ── Top 4 KPI Summary Cards (Figma 1535:24869 / 1536:26535) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[15px] w-full">
        {/* Card 1: Total appointments */}
        <div className="bg-white border border-[#dfeae8] rounded-[13px] p-[16px] relative flex flex-col justify-between min-h-[104px]">
          <span className="text-[#7d9290] text-[14px] font-medium leading-[20px]">
            Total appointments
          </span>
          <p className="text-[#244b48] text-[20px] font-bold leading-[30px] pt-[6px]">
            {isLoading ? '—' : metrics.totalAppointments}
          </p>
          <p className="text-[#1a8a7a] text-[10px] font-normal leading-[16px] pt-[5px]">
            {metrics.revenueGrowth >= 0 ? `+${metrics.revenueGrowth}%` : `${metrics.revenueGrowth}%`} vs previous period
          </p>
          <div className="absolute right-[14px] top-[14px] bg-[#dff3f1] rounded-[9px] size-[30px] flex items-center justify-center">
            <img src={figmaReportAppts} alt="" className="size-[17px]" />
          </div>
        </div>

        {/* Card 2: Completed services */}
        <div className="bg-white border border-[#dfeae8] rounded-[13px] p-[16px] relative flex flex-col justify-between min-h-[104px]">
          <span className="text-[#7d9290] text-[14px] font-medium leading-[20px]">
            Completed services
          </span>
          <p className="text-[#244b48] text-[20px] font-bold leading-[30px] pt-[6px]">
            {isLoading ? '—' : metrics.completedAppointments}
          </p>
          <p className="text-[#1a8a7a] text-[10px] font-normal leading-[16px] pt-[5px]">
            {metrics.completionRate}% completion rate
          </p>
          <div className="absolute right-[14px] top-[14px] bg-[#e1f5e9] rounded-[9px] size-[30px] flex items-center justify-center">
            <img src={figmaReportCompleted} alt="" className="size-[17px]" />
          </div>
        </div>

        {/* Card 3: No-show rate */}
        <div className="bg-white border border-[#dfeae8] rounded-[13px] p-[16px] relative flex flex-col justify-between min-h-[104px]">
          <span className="text-[#7d9290] text-[14px] font-medium leading-[20px]">
            No-show rate
          </span>
          <p className="text-[#244b48] text-[20px] font-bold leading-[30px] pt-[6px]">
            {isLoading ? '—' : `${metrics.noShowRate}%`}
          </p>
          <p className="text-[#1a8a7a] text-[10px] font-normal leading-[16px] pt-[5px]">
            Period average
          </p>
          <div className="absolute right-[14px] top-[14px] bg-[#fbe6e4] rounded-[9px] size-[30px] flex items-center justify-center">
            <img src={figmaReportNoShow} alt="" className="size-[17px]" />
          </div>
        </div>

        {/* Card 4: Estimated revenue */}
        <div className="bg-white border border-[#dfeae8] rounded-[13px] p-[16px] relative flex flex-col justify-between min-h-[104px]">
          <span className="text-[#7d9290] text-[14px] font-medium leading-[20px]">
            Estimated revenue
          </span>
          <p className="text-[#244b48] text-[20px] font-bold leading-[30px] pt-[6px]">
            {isLoading ? '—' : `₱${metrics.totalRevenue.toLocaleString()}`}
          </p>
          <p className="text-[#1a8a7a] text-[10px] font-normal leading-[16px] pt-[5px]">
            Completed sessions
          </p>
          <div className="absolute right-[14px] top-[14px] bg-[#e7eef8] rounded-[9px] size-[30px] flex items-center justify-center">
            <img src={figmaReportRevenue} alt="" className="size-[17px]" />
          </div>
        </div>
      </div>

      {/* ── Analytics 2-Column Widget Grid (Figma 1536:25613 / 1536:26578) ── */}
      {enabledWidgetCount === 0 ? (
        <div className="bg-white border border-[#dfeae8] rounded-[14px] p-12 flex flex-col items-center justify-center text-center">
          <p className="text-[#315451] text-[14px]">All analytics widgets are hidden.</p>
          <button
            type="button"
            onClick={() => setShowReportBuilder(true)}
            className="mt-3 text-[#1a8a7a] text-[12px] font-semibold hover:underline cursor-pointer"
          >
            Open Report builder to enable widgets
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-[15px] w-full">
          {/* 1. Appointments vs no-shows */}
          {enabledWidgets.appointmentTrend && (
            <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col overflow-hidden">
              <div className="border-b border-[#edf3f2] px-[18px] py-[16px] min-h-[67px] flex flex-col justify-center">
                <h2 className="text-[#102f2e] text-[18px] font-semibold leading-[28px]">
                  Appointments vs no-shows
                </h2>
                <p className="text-[#315451] text-[12px] font-normal leading-[16px] mt-0.5">
                  Activity for {activePresetLabel.toLowerCase()}
                </p>
              </div>

              <div className="flex flex-col flex-1 justify-between px-[25px] pt-[28px] pb-[17px]">
                <div className="flex items-end gap-[13px] h-[192px] w-full">
                  {trendData.map((item, idx) => {
                    const apptsH = Math.max(4, Math.round((Number(item.appointments || 0) / maxTrendAppointments) * 140));
                    const noShowH = item.noShows > 0
                      ? Math.max(6, Math.round((Number(item.noShows || 0) / maxTrendAppointments) * 140))
                      : 4;
                    return (
                      <div
                        key={`${item.month}-${idx}`}
                        onMouseEnter={() => setHoveredTrendIdx(idx)}
                        onMouseLeave={() => setHoveredTrendIdx(null)}
                        className="flex-1 flex flex-col items-center justify-end gap-[7px] h-full relative group"
                      >
                        {hoveredTrendIdx === idx && (
                          <div className="absolute -top-2 z-10 bg-[#102f2e] text-white text-[10px] px-2 py-1 rounded-[5px] shadow-md whitespace-nowrap pointer-events-none">
                            {item.month}: {item.appointments} appts · {item.noShows} no-shows
                          </div>
                        )}
                        <div className="border-b border-[#dfe8e7] w-full h-[170px] flex items-end justify-center gap-[3px]">
                          <div
                            className="bg-[#2bb5a8] w-[18px] rounded-t-[4px] transition-all"
                            style={{ height: `${apptsH}px` }}
                          />
                          <div
                            className="bg-[#ef8a84] w-[10px] rounded-t-[3px] transition-all"
                            style={{ height: `${noShowH}px` }}
                          />
                        </div>
                        <span className="text-[#315451] text-[10px] font-medium leading-[16px]">
                          {item.month}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Legend */}
                <div className="flex items-center justify-center gap-[14px] pt-[12px]">
                  <div className="flex items-center gap-[5px]">
                    <div className="bg-[#2bb5a8] rounded-[2px] size-[7px]" />
                    <span className="text-[#7d9290] text-[12px] leading-[16px]">Appointments</span>
                  </div>
                  <div className="flex items-center gap-[5px]">
                    <div className="bg-[#ef8a84] rounded-[2px] size-[7px]" />
                    <span className="text-[#7d9290] text-[12px] leading-[16px]">No-shows</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. Revenue trend */}
          {enabledWidgets.revenueTrend && (
            <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col overflow-hidden">
              <div className="border-b border-[#edf3f2] px-[18px] py-[16px] min-h-[67px] flex items-center justify-between gap-4">
                <div className="flex flex-col">
                  <h2 className="text-[#102f2e] text-[18px] font-semibold leading-[28px]">
                    Revenue trend
                  </h2>
                  <p className="text-[#315451] text-[12px] font-normal leading-[16px] mt-0.5">
                    Estimated completed-service revenue
                  </p>
                </div>
                <span className="text-[#102f2e] text-[20px] font-bold leading-[24px] shrink-0">
                  ₱{metrics.totalRevenue.toLocaleString()}
                </span>
              </div>

              <div className="flex flex-col flex-1 justify-between px-[22px] pt-[20px] pb-[14px]">
                <div className="relative w-full h-[215px]">
                  <svg viewBox="0 0 500 160" className="w-full h-full overflow-visible" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="revFillGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2bb5a8" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="#2bb5a8" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    {/* Gridlines */}
                    {[30, 70, 110, 150].map((yPos) => (
                      <line
                        key={yPos}
                        x1="0"
                        y1={yPos}
                        x2="500"
                        y2={yPos}
                        stroke="#edf3f2"
                        strokeWidth="1"
                      />
                    ))}
                    {revenueAreaD && <path d={revenueAreaD} fill="url(#revFillGrad)" />}
                    {revenuePathD && (
                      <path
                        d={revenuePathD}
                        fill="none"
                        stroke="#17918c"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    {revenuePoints.map((pt, idx) => (
                      <g
                        key={idx}
                        onMouseEnter={() => setHoveredRevIdx(idx)}
                        onMouseLeave={() => setHoveredRevIdx(null)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={hoveredRevIdx === idx ? 5.5 : 4}
                          fill="#2bb5a8"
                          stroke="#ffffff"
                          strokeWidth="1.8"
                        />
                      </g>
                    ))}
                  </svg>

                  {hoveredRevIdx !== null && revenuePoints[hoveredRevIdx] && (
                    <div className="absolute top-1 right-2 bg-[#102f2e] text-white text-[10px] px-2.5 py-1 rounded-[5px] shadow-md pointer-events-none">
                      {revenuePoints[hoveredRevIdx].label}: ₱{revenuePoints[hoveredRevIdx].val.toLocaleString()}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  {trendData.map((item, idx) => (
                    <span
                      key={`${item.month}-lbl-${idx}`}
                      className="text-[#315451] text-[10px] font-medium leading-[16px]"
                    >
                      {item.month}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. Service distribution */}
          {enabledWidgets.serviceDistribution && (
            <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col overflow-hidden">
              <div className="border-b border-[#edf3f2] px-[18px] py-[16px] min-h-[67px] flex flex-col justify-center">
                <h2 className="text-[#102f2e] text-[18px] font-semibold leading-[28px]">
                  Service distribution
                </h2>
                <p className="text-[#315451] text-[12px] font-normal leading-[16px] mt-0.5">
                  Completed appointments by category
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-[32px] sm:gap-[40px] p-[25px] min-h-[270px] flex-1">
                {/* Donut Chart */}
                <div className="relative size-[150px] shrink-0 flex items-center justify-center">
                  <svg viewBox="0 0 150 150" className="size-full -rotate-90">
                    <circle
                      cx="75"
                      cy="75"
                      r="57"
                      fill="none"
                      stroke="#edf3f2"
                      strokeWidth="30"
                    />
                    {serviceSegments.map((seg, idx) => (
                      <circle
                        key={idx}
                        cx="75"
                        cy="75"
                        r="57"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="30"
                        strokeDasharray={seg.dasharray}
                        strokeDashoffset={seg.dashoffset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[#143c3b] text-[20px] font-bold leading-[26px]">
                      {totalServiceCount}
                    </span>
                    <span className="text-[#8b9d9b] text-[12px] font-normal leading-[16px]">
                      Services
                    </span>
                  </div>
                </div>

                {/* Legend */}
                <div className="flex flex-col gap-[12px] min-w-[170px]">
                  {serviceDistribution.length === 0 ? (
                    <span className="text-[#7d9290] text-[12px]">No completed services recorded</span>
                  ) : (
                    serviceDistribution.slice(0, 4).map((s, idx) => (
                      <div key={s.name} className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-[7px]">
                          <div
                            className="size-[8px] rounded-[3px] shrink-0"
                            style={{ backgroundColor: SERVICE_COLORS[idx % SERVICE_COLORS.length] }}
                          />
                          <span className="text-[#3f6562] text-[14px] font-normal leading-[20px]">
                            {s.name}
                          </span>
                        </div>
                        <span className="text-[#3f6562] text-[10px] font-medium leading-[16px]">
                          {s.percentage}%
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 4. Peak hours */}
          {enabledWidgets.peakHours && (
            <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col overflow-hidden">
              <div className="border-b border-[#edf3f2] px-[18px] py-[16px] min-h-[67px] flex flex-col justify-center">
                <h2 className="text-[#102f2e] text-[18px] font-semibold leading-[28px]">
                  Peak hours
                </h2>
                <p className="text-[#315451] text-[12px] font-normal leading-[16px] mt-0.5">
                  Average visits by time of day
                </p>
              </div>

              <div className="flex items-end gap-[8px] h-[270px] px-[22px] pt-[30px] pb-[18px]">
                {peakHours.map((slot, idx) => {
                  const barH = slot.count > 0 ? Math.max(12, Math.round((Number(slot.count) / maxPeakHour) * 185)) : 6;
                  return (
                    <div
                      key={`${slot.hour}-${idx}`}
                      onMouseEnter={() => setHoveredHourIdx(idx)}
                      onMouseLeave={() => setHoveredHourIdx(null)}
                      className="flex-1 h-full border-b border-[#dfe8e7] flex flex-col items-center justify-end gap-[7px] relative"
                    >
                      {hoveredHourIdx === idx && (
                        <div className="absolute -top-1 z-10 bg-[#102f2e] text-white text-[10px] px-2 py-1 rounded-[5px] shadow-md whitespace-nowrap pointer-events-none">
                          {slot.hour}: {slot.count} visits
                        </div>
                      )}
                      <div
                        className="bg-[#176f6a] w-[18px] sm:w-[25px] rounded-t-[5px] transition-all"
                        style={{ height: `${barH}px` }}
                      />
                      <span className="text-[#315451] text-[10px] font-medium leading-[16px]">
                        {slot.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. Patient segmentation */}
          {enabledWidgets.patientSegmentation && (
            <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col overflow-hidden">
              <div className="border-b border-[#edf3f2] px-[18px] py-[16px] min-h-[67px] flex flex-col justify-center">
                <h2 className="text-[#102f2e] text-[18px] font-semibold leading-[28px]">
                  Patient segmentation
                </h2>
                <p className="text-[#315451] text-[12px] font-normal leading-[16px] mt-0.5">
                  New and returning patients
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-[32px] sm:gap-[45px] p-[25px] min-h-[270px] flex-1">
                {/* Donut Ring */}
                <div className="relative size-[150px] shrink-0 flex items-center justify-center">
                  <svg viewBox="0 0 150 150" className="size-full -rotate-90">
                    <circle
                      cx="75"
                      cy="75"
                      r="57"
                      fill="none"
                      stroke="#a9ddd9"
                      strokeWidth="30"
                    />
                    <circle
                      cx="75"
                      cy="75"
                      r="57"
                      fill="none"
                      stroke="#2bb5a8"
                      strokeWidth="30"
                      strokeDasharray={`${(patientSegmentation.returningPercentage / 100) * (2 * Math.PI * 57)} ${2 * Math.PI * 57}`}
                    />
                  </svg>
                </div>

                {/* Stats Stack */}
                <div className="flex flex-col gap-[20px] min-w-[140px]">
                  <div className="flex flex-col">
                    <span className="text-[#7e9491] text-[14px] font-normal leading-[20px]">
                      New patients
                    </span>
                    <span className="text-[#244b48] text-[20px] font-bold leading-[30px] pt-[4px]">
                      {patientSegmentation.newPatients}
                    </span>
                    <span className="text-[#7e9491] text-[10px] font-normal leading-[14px] pt-[2px]">
                      {patientSegmentation.newPercentage}% of total
                    </span>
                  </div>

                  <div className="flex flex-col">
                    <span className="text-[#7e9491] text-[14px] font-normal leading-[20px]">
                      Returning
                    </span>
                    <span className="text-[#244b48] text-[20px] font-bold leading-[30px] pt-[4px]">
                      {patientSegmentation.returningPatients}
                    </span>
                    <span className="text-[#7e9491] text-[10px] font-normal leading-[14px] pt-[2px]">
                      {patientSegmentation.returningPercentage}% of total
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 6. Peak days */}
          {enabledWidgets.peakDays && (
            <div className="bg-white border border-[#dfeae8] rounded-[14px] shadow-[0px_3px_10px_0px_rgba(36,95,89,0.03)] flex flex-col overflow-hidden">
              <div className="border-b border-[#edf3f2] px-[18px] py-[16px] min-h-[67px] flex flex-col justify-center">
                <h2 className="text-[#102f2e] text-[18px] font-semibold leading-[28px]">
                  Peak days
                </h2>
                <p className="text-[#315451] text-[12px] font-normal leading-[16px] mt-0.5">
                  Average visits per weekday
                </p>
              </div>

              <div className="flex items-end gap-[8px] h-[270px] px-[22px] pt-[30px] pb-[18px]">
                {peakDays.map((item, idx) => {
                  const barH = item.count > 0 ? Math.max(12, Math.round((Number(item.count) / maxPeakDay) * 185)) : 6;
                  return (
                    <div
                      key={`${item.day}-${idx}`}
                      onMouseEnter={() => setHoveredDayIdx(idx)}
                      onMouseLeave={() => setHoveredDayIdx(null)}
                      className="flex-1 h-full border-b border-[#dfe8e7] flex flex-col items-center justify-end gap-[7px] relative"
                    >
                      {hoveredDayIdx === idx && (
                        <div className="absolute -top-1 z-10 bg-[#102f2e] text-white text-[10px] px-2 py-1 rounded-[5px] shadow-md whitespace-nowrap pointer-events-none">
                          {item.day}: {item.count} visits
                        </div>
                      )}
                      <div
                        className="bg-[#176f6a] w-[22px] sm:w-[25px] rounded-t-[5px] transition-all"
                        style={{ height: `${barH}px` }}
                      />
                      <span className="text-[#315451] text-[10px] font-medium leading-[16px]">
                        {item.day}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          REPORT BUILDER DRAWER (Figma 1536:29676)
      ══════════════════════════════════════════════════════════════════════ */}
      {showReportBuilder && (
        <div
          className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] flex justify-end"
          onClick={() => setShowReportBuilder(false)}
        >
          <div
            className="bg-white w-full max-w-[360px] h-full shadow-[-15px_0px_22.5px_rgba(23,59,56,0.19)] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="border-b border-[#e5edec] p-[24px] flex items-start justify-between gap-4">
              <div className="flex flex-col">
                <span className="text-[#17918c] text-[10px] font-medium uppercase leading-[16px]">
                  CUSTOMIZE REPORT
                </span>
                <h2 className="text-[#143c3b] text-[18px] font-semibold leading-[28px] pt-[5px]">
                  Report builder
                </h2>
                <p className="text-[#879a97] text-[12px] font-normal leading-[16px] pt-[5px]">
                  Choose which widgets appear in analytics and PDF exports.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReportBuilder(false)}
                className="text-[#718986] hover:text-[#102f2e] text-[28px] leading-[28px] cursor-pointer"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {/* Widget Toggles */}
            <div className="px-[22px] py-[10px] flex-1 overflow-y-auto flex flex-col">
              {WIDGET_DEFINITIONS.map((w) => {
                const isOn = enabledWidgets[w.key];
                return (
                  <div
                    key={w.key}
                    className="border-b border-[#edf2f1] py-[12px] flex items-center justify-between gap-4"
                  >
                    <div className="flex flex-col">
                      <span className="text-[#143c3b] text-[14px] font-bold leading-[20px]">
                        {w.label}
                      </span>
                      <span className="text-[#315451] text-[10px] font-normal leading-[16px] pt-[4px]">
                        {isOn ? 'Included in report' : 'Hidden from report'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleWidget(w.key)}
                      className={`w-[60px] px-[4px] py-[3px] rounded-full flex transition-all cursor-pointer shrink-0 ${
                        isOn ? 'bg-[#1a8a7a] justify-end' : 'bg-[#d6e6e4] justify-start'
                      }`}
                      aria-pressed={isOn}
                    >
                      <div className="bg-white rounded-full size-[18px] shadow-[0px_1px_3px_0px_rgba(0,0,0,0.1)]" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          EXPORT PDF PREVIEW MODAL (Figma 1536:28998)
      ══════════════════════════════════════════════════════════════════════ */}
      {showExportModal && (
        <div
          className="fixed inset-0 z-50 backdrop-blur-[3.5px] bg-[rgba(54,73,70,0.5)] flex justify-center overflow-y-auto py-8 px-4"
          onClick={() => setShowExportModal(false)}
        >
          <div
            className="w-full max-w-[760px] flex flex-col gap-[10px] my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Action Buttons */}
            <div className="flex items-center justify-end gap-[7px] w-full">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="bg-white border border-[#d6e6e4] rounded-[10px] h-[40px] px-[15px] text-[#3f6562] text-[14px] font-bold leading-[20px] hover:bg-[#f7faf9] transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                className="h-[40px] px-[15px] rounded-[10px] border border-[#218f8a] text-white text-[14px] font-bold leading-[20px] shadow-[0px_6px_8px_0px_rgba(36,140,135,0.18)] hover:opacity-95 transition-all cursor-pointer"
                style={{
                  backgroundImage: 'linear-gradient(165.56deg, rgb(22, 133, 128) 0%, rgb(85, 198, 194) 100%)',
                }}
              >
                Print/Save PDF
              </button>
            </div>

            {/* White Paper Sheet Preview */}
            <div className="bg-white px-[20px] sm:px-[28px] py-[35px] shadow-[0px_12px_17.5px_rgba(23,59,56,0.13)] flex flex-col gap-[15px]">
              {/* Clinic Header */}
              <div className="border-b-2 border-[#267f7a] pb-[20px] flex items-center justify-between gap-4">
                <div className="flex items-center gap-[10px]">
                  <div className="bg-white rounded-[10px] shadow-[0px_1px_3.8px_0px_rgba(0,0,0,0.12)] size-[47px] flex items-center justify-center overflow-hidden">
                    <img src={pivodentLogoImg} alt="Pivodent" className="size-[34px] object-contain" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[#0c3433] text-[14px] font-bold leading-[20px]">
                      PIVODENT
                    </span>
                    <span className="text-[#b5c5b9] text-[8px] font-normal leading-[12px]">
                      Dental Clinic
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end text-right">
                  <span className="text-[#143c3b] text-[11px] font-bold leading-[15px]">
                    {clinicInfo.clinic_name || clinicInfo.name || 'Pivodent Dental Clinic'}
                  </span>
                  <span className="text-[#8a9c9a] text-[9px] leading-[12px] pt-[3px]">
                    {clinicInfo.address || 'Main Branch'}{clinicInfo.contact_number ? ` · ${clinicInfo.contact_number}` : ''}
                  </span>
                </div>
              </div>

              {/* Report Title */}
              <div className="flex flex-col gap-[5px] py-[5px]">
                <span className="text-[#17918c] text-[12px] font-medium uppercase leading-[16px]">
                  OPERATIONS REPORT
                </span>
                <h1 className="text-[#102f2e] text-[28px] sm:text-[32px] font-normal leading-[42px]">
                  Clinic Analytics
                </h1>
                <p className="text-[#7d9290] text-[12px] font-normal leading-[16px]">
                  All enabled report data ({activePresetLabel}) · Generated {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                </p>
              </div>

              {/* 3 Mini KPI Boxes */}
              <div className="grid grid-cols-3 gap-[8px]">
                <div className="bg-[#edf7f6] rounded-[8px] p-[13px] flex flex-col">
                  <span className="text-[#718a88] text-[9px] leading-[12px]">Appointments</span>
                  <span className="text-[#143c3b] text-[16px] font-bold leading-[24px] pt-[4px]">
                    {metrics.totalAppointments}
                  </span>
                </div>
                <div className="bg-[#edf7f6] rounded-[8px] p-[13px] flex flex-col">
                  <span className="text-[#718a88] text-[9px] leading-[12px]">Completed</span>
                  <span className="text-[#143c3b] text-[16px] font-bold leading-[24px] pt-[4px]">
                    {metrics.completedAppointments}
                  </span>
                </div>
                <div className="bg-[#edf7f6] rounded-[8px] p-[13px] flex flex-col">
                  <span className="text-[#718a88] text-[9px] leading-[12px]">Revenue</span>
                  <span className="text-[#143c3b] text-[16px] font-bold leading-[24px] pt-[4px]">
                    ₱{metrics.totalRevenue.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Preview Sections Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[12px] pt-[10px]">
                {enabledWidgets.appointmentTrend && (
                  <div className="border border-[#dfe8e7] rounded-[8px] p-[14px] min-h-[125px] flex flex-col justify-between">
                    <h3 className="text-[#102f2e] text-[14px] font-normal leading-[20px]">
                      Appointment trend
                    </h3>
                    <div className="border-b border-[#dfe8e7] h-[75px] flex items-end justify-around pt-3">
                      {trendData.slice(0, 6).map((d, i) => {
                        const h = Math.max(8, Math.round((Number(d.appointments || 0) / maxTrendAppointments) * 60));
                        return (
                          <div
                            key={i}
                            className="bg-[#2bb5a8] w-[14px] rounded-t-[3px]"
                            style={{ height: `${h}px` }}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {enabledWidgets.revenueTrend && (
                  <div className="border border-[#dfe8e7] rounded-[8px] p-[14px] min-h-[125px] flex flex-col justify-between">
                    <h3 className="text-[#102f2e] text-[14px] font-normal leading-[20px]">
                      Revenue trend
                    </h3>
                    <div className="grid grid-cols-3 gap-[6px] pt-[10px]">
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Estimated revenue</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">
                          ₱{metrics.totalRevenue.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Average per visit</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">
                          ₱{avgPerVisit.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Completed services</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">
                          {metrics.completedAppointments}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {enabledWidgets.serviceDistribution && (
                  <div className="border border-[#dfe8e7] rounded-[8px] p-[14px] min-h-[125px] flex flex-col justify-between">
                    <h3 className="text-[#102f2e] text-[14px] font-normal leading-[20px]">
                      Service distribution
                    </h3>
                    <div className="grid grid-cols-3 gap-[6px] pt-[10px]">
                      {serviceDistribution.length === 0 ? (
                        <span className="text-[#7d9290] text-[10px] col-span-3">No completed services</span>
                      ) : (
                        serviceDistribution.slice(0, 4).map((s) => (
                          <div key={s.name}>
                            <span className="text-[#7d9290] text-[10px] block truncate">{s.name}</span>
                            <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">{s.percentage}%</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {enabledWidgets.peakHours && (
                  <div className="border border-[#dfe8e7] rounded-[8px] p-[14px] min-h-[125px] flex flex-col justify-between">
                    <h3 className="text-[#102f2e] text-[14px] font-normal leading-[20px]">
                      Peak hours
                    </h3>
                    <div className="grid grid-cols-3 gap-[6px] pt-[10px]">
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Busiest window</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">{peakHoursSummary.busiest}</span>
                      </div>
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Secondary peak</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">{peakHoursSummary.secondary}</span>
                      </div>
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Average wait</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">{peakHoursSummary.avgWait}</span>
                      </div>
                    </div>
                  </div>
                )}

                {enabledWidgets.patientSegmentation && (
                  <div className="border border-[#dfe8e7] rounded-[8px] p-[14px] min-h-[125px] flex flex-col justify-between">
                    <h3 className="text-[#102f2e] text-[14px] font-normal leading-[20px]">
                      Patient segmentation
                    </h3>
                    <div className="grid grid-cols-3 gap-[6px] pt-[10px]">
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">New patients</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">{patientSegmentation.newPatients}</span>
                      </div>
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Returning patients</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">{patientSegmentation.returningPatients}</span>
                      </div>
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Return rate</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">{patientSegmentation.returningPercentage}%</span>
                      </div>
                    </div>
                  </div>
                )}

                {enabledWidgets.peakDays && (
                  <div className="border border-[#dfe8e7] rounded-[8px] p-[14px] min-h-[125px] flex flex-col justify-between">
                    <h3 className="text-[#102f2e] text-[14px] font-normal leading-[20px]">
                      Peak days
                    </h3>
                    <div className="grid grid-cols-3 gap-[6px] pt-[10px]">
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Busiest day</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">{peakDaysSummary.busiest}</span>
                      </div>
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Average visits</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">{peakDaysSummary.avg}</span>
                      </div>
                      <div>
                        <span className="text-[#7d9290] text-[10px] block">Quietest day</span>
                        <span className="text-[#3f6562] text-[12px] font-bold pt-1 block">{peakDaysSummary.quietest}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="border-t border-[#dfe8e7] pt-[9px] mt-[10px]">
                <p className="text-[#9ba9a8] text-[9px] leading-[12px]">
                  Confidential · {clinicInfo.clinic_name || 'Pivodent Dental Clinic'} · {enabledWidgetCount} enabled widgets
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
