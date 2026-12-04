import { useMemo, useState } from 'react';

const PLAN_COLORS = {
  starter: '#6d83d6',
  growth: '#cf8b24',
  enterprise: '#17877d',
};

export function PlanDistributionChart({ starterCount = 0, growthCount = 0, enterpriseCount = 0, totalClinics = 0 }) {
  const segments = useMemo(() => {
    const raw = [
      { key: 'starter', label: 'Starter', count: starterCount, color: PLAN_COLORS.starter },
      { key: 'growth', label: 'Growth', count: growthCount, color: PLAN_COLORS.growth },
      { key: 'enterprise', label: 'Enterprise', count: enterpriseCount, color: PLAN_COLORS.enterprise },
    ];
    const sum = raw.reduce((acc, s) => acc + s.count, 0);
    return { raw, sum };
  }, [starterCount, growthCount, enterpriseCount]);

  // SVG donut geometry: 144x144 outer, 96x96 inner => ring thickness 24px, center radius = 60px
  const radius = 60;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="bg-white border border-[#dce8e6] rounded-[12px] p-[18px] shadow-[0px_2px_5px_rgba(35,76,70,0.03)] flex flex-col justify-between min-h-[264px]">
      <div className="flex items-start justify-between w-full">
        <div className="flex flex-col items-start">
          <h2 className="text-[#104645] text-[15px] font-semibold leading-[22px]">
            Plan distribution
          </h2>
          <p className="pt-[2px] text-[#7d9290] text-[12px] font-normal leading-[16px]">
            Active and suspended tenants
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-[36px] py-[14px] w-full flex-1">
        <div className="relative size-[144px] shrink-0 flex items-center justify-center">
          <svg
            width="144"
            height="144"
            viewBox="0 0 144 144"
            className="-rotate-90"
            aria-label="Plan distribution donut chart"
          >
            <circle
              cx="72"
              cy="72"
              r={radius}
              fill="none"
              stroke="#edf4f2"
              strokeWidth={strokeWidth}
            />
            {segments.sum > 0 &&
              segments.raw.map((seg) => {
                if (seg.count <= 0) return null;
                const fraction = seg.count / segments.sum;
                const dashLength = fraction * circumference;
                const dashOffset = -cumulativeOffset;
                cumulativeOffset += dashLength;
                return (
                  <circle
                    key={seg.key}
                    cx="72"
                    cy="72"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${dashLength} ${circumference - dashLength}`}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                  />
                );
              })}
          </svg>
          <div className="absolute bg-white rounded-full size-[96px] flex flex-col items-center justify-center pointer-events-none">
            <span className="text-[#104645] text-[24px] font-bold leading-[30px] text-center">
              {totalClinics}
            </span>
            <span className="text-[#7d9290] text-[11px] font-medium leading-[15px] text-center">
              Clinics
            </span>
          </div>
        </div>

        <div className="flex flex-col items-start gap-[12px] min-w-[132px]">
          {segments.raw.map((seg) => (
            <div key={seg.key} className="flex items-center gap-[10px] w-full">
              <span
                className="size-[10px] rounded-full shrink-0"
                style={{ backgroundColor: seg.color }}
              />
              <span className="flex-1 text-[#3f6562] text-[13px] font-normal leading-[18px]">
                {seg.label}
              </span>
              <span className="text-[#104645] text-[13px] font-bold leading-[18px]">
                {seg.count}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Generates a smooth monotone cubic spline SVG path through (x, y) points.
 */
function buildSmoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export function NewTenantsLineChart({ data = [] }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const chartData = useMemo(() => {
    if (Array.isArray(data) && data.length > 0) return data;
    const now = new Date();
    const fallback = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      fallback.push({
        label: dt.toLocaleString('en-US', { month: 'short' }),
        count: 0,
      });
    }
    return fallback;
  }, [data]);

  const width = 520;
  const height = 160;
  const padX = 18;
  const padTop = 24;
  const padBottom = 14;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;
  const baselineY = height - padBottom;

  const maxVal = Math.max(1, ...chartData.map((d) => Number(d.count) || 0));

  const points = chartData.map((d, idx) => {
    const x =
      chartData.length > 1
        ? padX + (idx / (chartData.length - 1)) * plotW
        : width / 2;
    const ratio = (Number(d.count) || 0) / maxVal;
    const y = baselineY - ratio * (plotH - 8) - 4;
    return { x, y, ...d };
  });

  const linePath = buildSmoothPath(points);
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${baselineY} L ${points[0].x} ${baselineY} Z`
      : '';

  const gridYs = [0, 1, 2, 3].map((step) => padTop + (step / 3) * (baselineY - padTop));

  return (
    <div className="bg-white border border-[#dce8e6] rounded-[12px] p-[18px] shadow-[0px_2px_5px_rgba(35,76,70,0.03)] flex flex-col justify-between min-h-[264px]">
      <div className="flex items-start justify-between w-full gap-2">
        <div className="flex flex-col items-start">
          <h2 className="text-[#104645] text-[15px] font-semibold leading-[22px]">
            New tenants
          </h2>
          <p className="pt-[2px] text-[#7d9290] text-[12px] font-normal leading-[16px]">
            Last 6 months
          </p>
        </div>
        {hoveredIdx !== null && points[hoveredIdx] && (
          <div className="px-2.5 py-1 rounded-[6px] bg-[#edf7f5] text-[#104645] text-[11px] font-semibold shrink-0">
            {points[hoveredIdx].label}: {points[hoveredIdx].count}{' '}
            {points[hoveredIdx].count === 1 ? 'clinic' : 'clinics'}
          </div>
        )}
      </div>

      <div className="pt-[12px] w-full flex flex-col">
        <div className="relative w-full h-[156px]">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="w-full h-full overflow-visible"
            aria-label="New tenants line chart"
          >
            <defs>
              <linearGradient id="newTenantsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1b8e84" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#1b8e84" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {gridYs.map((gy, idx) => (
              <line
                key={idx}
                x1={padX}
                x2={width - padX}
                y1={gy}
                y2={gy}
                stroke="#e9f1ef"
                strokeWidth="1"
              />
            ))}

            {areaPath && <path d={areaPath} fill="url(#newTenantsAreaGrad)" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#188c82"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {points.map((pt, idx) => (
              <g
                key={pt.label + idx}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                {hoveredIdx === idx && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4.5"
                    fill="#ffffff"
                    stroke="#188c82"
                    strokeWidth="2.2"
                  />
                )}
              </g>
            ))}
          </svg>
        </div>

        <div className="flex items-center justify-between px-[8px] pt-[8px]">
          {chartData.map((d, idx) => (
            <span
              key={d.label + idx}
              className="text-[#7d9290] text-[11px] font-medium leading-[15px] text-center"
            >
              {d.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
